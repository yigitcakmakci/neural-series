// clipbox: runs a program in a window station of its own, for tests of the real clipboard. A window station has its own
// clipboard and desktop, so nothing the program copies reaches the user's clipboard and no window shows on the screen.
// Compiled by the tests with the C# compiler that ships with Windows (C# 5).
//   clipbox.exe <program> [arguments...]      answers one JSON line per command on stdin:
//     clip <folder>   the clipboard's formats, its text, its PNG (pano.png) and its bitmap (pano.dib) in that folder
//     text <base64>   puts this UTF-8 text on the clipboard
//     quit            (or stdin closing) ends the program with every process it started
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class Clipbox
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct STARTUPINFO
    {
        public int cb; public string lpReserved, lpDesktop, lpTitle;
        public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
        public short wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public int pid, tid; }
    [StructLayout(LayoutKind.Sequential)]
    struct JOB_BASIC { public long a, b; public uint LimitFlags; public UIntPtr c, d; public uint e; public UIntPtr f; public uint g, h; }
    [StructLayout(LayoutKind.Sequential)]
    struct JOB_EXT { public JOB_BASIC Basic; public ulong i1, i2, i3, i4, i5, i6; public UIntPtr m1, m2, m3, m4; }

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateWindowStation(string name, uint flags, uint access, IntPtr sa);
    [DllImport("user32.dll", SetLastError = true)] static extern bool SetProcessWindowStation(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetProcessWindowStation();
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktop(string name, IntPtr device, IntPtr mode, uint flags, uint access, IntPtr sa);
    [DllImport("user32.dll", SetLastError = true)] static extern bool SetThreadDesktop(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool GetUserObjectInformation(IntPtr h, int index, StringBuilder buf, int size, out int needed);
    [DllImport("user32.dll", SetLastError = true)] static extern bool OpenClipboard(IntPtr owner);
    [DllImport("user32.dll")] static extern bool CloseClipboard();
    [DllImport("user32.dll")] static extern bool EmptyClipboard();
    [DllImport("user32.dll")] static extern uint EnumClipboardFormats(uint format);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClipboardFormatName(uint format, StringBuilder name, int max);
    [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint format);
    [DllImport("user32.dll")] static extern IntPtr SetClipboardData(uint format, IntPtr mem);
    [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr h);
    [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr h);
    [DllImport("kernel32.dll")] static extern UIntPtr GlobalSize(IntPtr h);
    [DllImport("kernel32.dll")] static extern IntPtr GlobalAlloc(uint flags, UIntPtr size);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool CreateProcess(string app, StringBuilder cmd, IntPtr pa, IntPtr ta, bool inherit, uint flags, IntPtr env, string dir, ref STARTUPINFO si, out PROCESS_INFORMATION pi);
    [DllImport("kernel32.dll")] static extern uint ResumeThread(IntPtr h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr sa, string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int kind, ref JOB_EXT info, int size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] static extern bool TerminateJobObject(IntPtr job, uint code);

    const uint CF_TEXT = 1, CF_DIB = 8, CF_UNICODETEXT = 13;

    static string Json(string s)
    {
        if (s == null) return "null";
        var b = new StringBuilder("\"");
        foreach (char c in s)
        {
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c < 32 || c > 126) b.Append("\\u").Append(((int)c).ToString("x4"));
            else b.Append(c);
        }
        return b.Append('"').ToString();
    }
    static void Say(string line) { Console.Out.WriteLine(line); Console.Out.Flush(); }
    static void Fail(string what) { Say("{\"ok\":false,\"error\":" + Json(what + ": " + new Win32Exception(Marshal.GetLastWin32Error()).Message) + "}"); }
    static string Quote(string a) { return a.Length > 0 && a.IndexOfAny(new[] { ' ', '\t', '"' }) < 0 ? a : "\"" + a.Replace("\"", "\\\"") + "\""; }
    static bool Open()
    {
        for (int i = 0; i < 40; i++) { if (OpenClipboard(IntPtr.Zero)) return true; Thread.Sleep(25); }
        return false;
    }
    static byte[] Bytes(uint format)
    {
        IntPtr h = GetClipboardData(format);
        if (h == IntPtr.Zero) return null;
        IntPtr p = GlobalLock(h);
        if (p == IntPtr.Zero) return null;
        var b = new byte[(int)GlobalSize(h).ToUInt32()];
        Marshal.Copy(p, b, 0, b.Length);
        GlobalUnlock(h);
        return b;
    }
    static string Name(uint f)
    {
        var s = new StringBuilder(128);
        if (GetClipboardFormatName(f, s, 128) > 0) return s.ToString();
        switch (f) { case 1: return "CF_TEXT"; case 2: return "CF_BITMAP"; case 8: return "CF_DIB"; case 13: return "CF_UNICODETEXT"; case 17: return "CF_DIBV5"; default: return "CF_" + f; }
    }
    static string Clip(string dir)
    {
        if (!Open()) return "{\"ok\":false,\"error\":\"the clipboard is busy\"}";
        try
        {
            var names = new List<string>();
            string text = null;
            bool png = false, dib = false;
            for (uint f = EnumClipboardFormats(0); f != 0; f = EnumClipboardFormats(f))
            {
                string n = Name(f);
                names.Add(Json(n));
                if (f == CF_UNICODETEXT) { var b = Bytes(f); if (b != null) { text = Encoding.Unicode.GetString(b); int z = text.IndexOf('\0'); if (z >= 0) text = text.Substring(0, z); } }
                if (f == CF_DIB) { var b = Bytes(f); if (b != null) { File.WriteAllBytes(Path.Combine(dir, "pano.dib"), b); dib = true; } }
                if (n == "PNG") { var b = Bytes(f); if (b != null) { File.WriteAllBytes(Path.Combine(dir, "pano.png"), b); png = true; } }
            }
            return "{\"ok\":true,\"formats\":[" + string.Join(",", names) + "],\"text\":" + Json(text) + ",\"png\":" + (png ? "true" : "false") + ",\"dib\":" + (dib ? "true" : "false") + "}";
        }
        finally { CloseClipboard(); }
    }
    static string SetText(string text)
    {
        if (!Open()) return "{\"ok\":false,\"error\":\"the clipboard is busy\"}";
        try
        {
            EmptyClipboard();
            var b = Encoding.Unicode.GetBytes(text + "\0");
            IntPtr h = GlobalAlloc(2, (UIntPtr)b.Length), p = GlobalLock(h);
            Marshal.Copy(b, 0, p, b.Length);
            GlobalUnlock(h);
            return SetClipboardData(CF_UNICODETEXT, h) != IntPtr.Zero ? "{\"ok\":true}" : "{\"ok\":false,\"error\":\"SetClipboardData\"}";
        }
        finally { CloseClipboard(); }
    }

    static int Main(string[] args)
    {
        if (args.Length == 0) return 2;
        // Without a name Windows makes one for this sign-in (a name of one's own needs administrator rights).
        IntPtr mine = GetProcessWindowStation();
        IntPtr station = CreateWindowStation(null, 0, 0x10000000, IntPtr.Zero);
        if (station == IntPtr.Zero) { Fail("CreateWindowStation"); return 1; }
        var name = new StringBuilder(256); int need;
        GetUserObjectInformation(station, 2, name, 512, out need);
        if (station == mine || name.ToString().Equals("WinSta0", StringComparison.OrdinalIgnoreCase)) { Say("{\"ok\":false,\"error\":\"not a separate window station\"}"); return 1; }
        if (!SetProcessWindowStation(station)) { Fail("SetProcessWindowStation"); return 1; }
        IntPtr desktop = CreateDesktop("clipbox", IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero);
        if (desktop == IntPtr.Zero) { Fail("CreateDesktop"); return 1; }
        SetThreadDesktop(desktop);
        // The station outlives a program while anything still holds it: start with nothing on its clipboard.
        if (Open()) { EmptyClipboard(); CloseClipboard(); }

        // Everything the program starts ends with this process.
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        var limits = new JOB_EXT(); limits.Basic.LimitFlags = 0x2000; // KILL_ON_JOB_CLOSE
        SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(typeof(JOB_EXT)));
        var cmd = new StringBuilder();
        foreach (var a in args) { if (cmd.Length > 0) cmd.Append(' '); cmd.Append(Quote(a)); }
        var si = new STARTUPINFO(); si.cb = Marshal.SizeOf(typeof(STARTUPINFO)); si.lpDesktop = name + "\\clipbox";
        PROCESS_INFORMATION pi;
        if (!CreateProcess(null, cmd, IntPtr.Zero, IntPtr.Zero, false, 0x4, IntPtr.Zero, null, ref si, out pi)) { Fail("CreateProcess"); return 1; }
        AssignProcessToJobObject(job, pi.hProcess);
        ResumeThread(pi.hThread);
        Say("{\"ok\":true,\"station\":" + Json(name.ToString()) + ",\"pid\":" + pi.pid + "}");

        string line;
        while ((line = Console.In.ReadLine()) != null && line != "quit")
        {
            try
            {
                if (line.StartsWith("clip ")) Say(Clip(line.Substring(5)));
                else if (line.StartsWith("text ")) Say(SetText(Encoding.UTF8.GetString(Convert.FromBase64String(line.Substring(5)))));
                else Say("{\"ok\":false,\"error\":\"unknown command\"}");
            }
            catch (Exception e) { Say("{\"ok\":false,\"error\":" + Json(e.Message) + "}"); }
        }
        TerminateJobObject(job, 0);
        return 0;
    }
}

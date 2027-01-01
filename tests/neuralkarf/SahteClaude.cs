// Plays Claude in the end-to-end test: a window that "opens voice mode" on Alt+Shift+V (holds the microphone for a few
// seconds and throws the sound away, plays a tone nobody can hear) and writes down every key it gets.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

class Fake : Form
{
    [StructLayout(LayoutKind.Sequential)] struct WAVEFORMATEX { public short tag, channels; public int rate, bytes; public short align, bits, extra; }
    [StructLayout(LayoutKind.Sequential)] struct WAVEHDR { public IntPtr data; public int length, recorded; public IntPtr user; public int flags, loops; public IntPtr next, reserved; }
    [DllImport("winmm.dll")] static extern int waveInOpen(out IntPtr h, int dev, ref WAVEFORMATEX f, IntPtr cb, IntPtr inst, int flags);
    [DllImport("winmm.dll")] static extern int waveInPrepareHeader(IntPtr h, IntPtr hdr, int size);
    [DllImport("winmm.dll")] static extern int waveInAddBuffer(IntPtr h, IntPtr hdr, int size);
    [DllImport("winmm.dll")] static extern int waveInStart(IntPtr h);
    [DllImport("winmm.dll")] static extern int waveInReset(IntPtr h);
    [DllImport("winmm.dll")] static extern int waveInClose(IntPtr h);
    [DllImport("winmm.dll")] static extern int waveOutOpen(out IntPtr h, int dev, ref WAVEFORMATEX f, IntPtr cb, IntPtr inst, int flags);
    [DllImport("winmm.dll")] static extern int waveOutPrepareHeader(IntPtr h, IntPtr hdr, int size);
    [DllImport("winmm.dll")] static extern int waveOutWrite(IntPtr h, IntPtr hdr, int size);
    [DllImport("winmm.dll")] static extern int waveOutReset(IntPtr h);
    [DllImport("winmm.dll")] static extern int waveOutClose(IntPtr h);

    static string log;
    static int ignore; // this many presses do nothing (tests the second attempt)
    IntPtr mic, speaker;
    static void Write(string s) { File.AppendAllText(log, DateTime.Now.ToString("HH:mm:ss.fff ") + s + "\r\n"); }

    static IntPtr Header(byte[] data)
    {
        IntPtr b = Marshal.AllocHGlobal(data.Length); Marshal.Copy(data, 0, b, data.Length);
        IntPtr p = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(WAVEHDR)));
        Marshal.StructureToPtr(new WAVEHDR { data = b, length = data.Length }, p, false);
        return p;
    }

    void Voice(bool on)
    {
        int hs = Marshal.SizeOf(typeof(WAVEHDR));
        if (!on)
        {
            if (mic != IntPtr.Zero) { waveInReset(mic); waveInClose(mic); mic = IntPtr.Zero; }
            if (speaker != IntPtr.Zero) { waveOutReset(speaker); waveOutClose(speaker); speaker = IntPtr.Zero; }
            Write("voice off");
            // another program takes the front, as when the user goes on working
            string other = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "BaskaPencere.exe");
            if (File.Exists(other)) System.Diagnostics.Process.Start(other, "");
            return;
        }
        var f = new WAVEFORMATEX { tag = 1, channels = 1, rate = 48000, bits = 16, align = 2, bytes = 96000 };
        int r = waveInOpen(out mic, -1, ref f, IntPtr.Zero, IntPtr.Zero, 0);
        for (int i = 0; r == 0 && i < 8; i++) { IntPtr h = Header(new byte[96000]); waveInPrepareHeader(mic, h, hs); waveInAddBuffer(mic, h, hs); }
        if (r == 0) waveInStart(mic);
        var tone = new byte[96000 * 2];
        for (int i = 0; i < tone.Length / 2; i++) BitConverter.GetBytes((short)(1600 * Math.Sin(2 * Math.PI * 18500 * i / 48000.0))).CopyTo(tone, i * 2);
        var t1 = new Timer { Interval = 2500 };
        t1.Tick += (s, e) => { t1.Stop(); if (waveOutOpen(out speaker, -1, ref f, IntPtr.Zero, IntPtr.Zero, 0) == 0) { IntPtr h = Header(tone); waveOutPrepareHeader(speaker, h, hs); waveOutWrite(speaker, h, hs); } };
        t1.Start();
        var t2 = new Timer { Interval = 6500 };
        t2.Tick += (s, e) => { t2.Stop(); Voice(false); };
        t2.Start();
        Write("voice on, microphone " + r);
    }

    protected override bool ProcessCmdKey(ref Message m, Keys k)
    {
        if (k == (Keys.Alt | Keys.Shift | Keys.V)) { if (ignore-- > 0) Write("Alt+Shift+V ignored"); else { Write("Alt+Shift+V"); Voice(mic == IntPtr.Zero); } return true; }
        if (k == Keys.F5) { System.Diagnostics.Process.Start(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "BaskaPencere.exe"), ""); return true; }
        Keys bare = k & Keys.KeyCode;
        if (bare != Keys.Menu && bare != Keys.ShiftKey) Write("key " + k);
        return base.ProcessCmdKey(ref m, k);
    }

    [STAThread]
    static void Main(string[] a)
    {
        if (a.Length == 0)
        {
            var o = new Form { Text = "Başka pencere (Karf denemesi)", Width = 360, Height = 120, StartPosition = FormStartPosition.Manual, Left = 420, Top = 500 };
            var t = new Timer { Interval = 9000 }; t.Tick += (s, e) => o.Close(); t.Start();
            Application.Run(o); return;
        }
        log = a[0]; ignore = a.Length > 1 ? int.Parse(a[1]) : 0;
        var w = new Fake { Text = "Sahte Claude (Karf denemesi)", Width = 360, Height = 120, StartPosition = FormStartPosition.Manual, Left = 40, Top = 500, WindowState = FormWindowState.Minimized };
        w.Activated += (s, e) => Write("in front"); w.Deactivate += (s, e) => Write("behind");
        Application.Run(w);
    }
}

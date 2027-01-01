// Everything that touches the Claude desktop app from outside: its window, its voice mode shortcut, and whether it is
// using the microphone or speaking right now (read from Windows' audio sessions; the sound itself is not touched).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace NeuralKarf
{
    static class Native
    {
        public delegate bool EnumProc(IntPtr h, IntPtr p);
        [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr p);
        [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
        [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
        [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
        [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint from, uint to, bool on);
        [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
        [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
        [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
        [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int index);
        [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr h, int index, int value);
        [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
        [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint code, uint type);
        [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] i, int size);
        [DllImport("kernel32.dll")] public static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
        [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder s, ref int n);

        [StructLayout(LayoutKind.Sequential)]
        public struct INPUT { public uint type; public KEYBDINPUT ki; public long pad; }
        [StructLayout(LayoutKind.Sequential)]
        public struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }

        public static uint ProcessOf(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); return pid; }

        public static string PathOf(uint pid)
        {
            IntPtr p = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
            if (p == IntPtr.Zero) return "";
            try { var s = new StringBuilder(1024); int n = s.Capacity; return QueryFullProcessImageName(p, 0, s, ref n) ? s.ToString() : ""; }
            finally { CloseHandle(p); }
        }

        static INPUT Key(ushort vk, bool up)
        {
            return new INPUT { type = 1, ki = new KEYBDINPUT { vk = vk, scan = (ushort)MapVirtualKey(vk, 0), flags = up ? 2u : 0u } };
        }
        public static void Hold(ushort vk, bool down) { SendInput(1, new[] { Key(vk, !down) }, Marshal.SizeOf(typeof(INPUT))); }
        public static bool Press(params ushort[] keys)
        {
            INPUT[] all = keys.Select(k => Key(k, false)).Concat(keys.Reverse().Select(k => Key(k, true))).ToArray();
            return SendInput((uint)all.Length, all, Marshal.SizeOf(typeof(INPUT))) == all.Length;
        }
    }

    /* ---------- Windows' audio sessions ---------- */
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DeviceEnumerator { }
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator
    {
        [PreserveSig] int EnumAudioEndpoints(int flow, int states, out IMMDeviceCollection list);
        [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
    }
    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceCollection
    {
        [PreserveSig] int GetCount(out int n);
        [PreserveSig] int Item(int i, out IMMDevice device);
    }
    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, int context, IntPtr parameters, [MarshalAs(UnmanagedType.IUnknown)] out object o);
        [PreserveSig] int OpenPropertyStore(int access, out IntPtr store);
        [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
    }
    [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionManager2
    {
        [PreserveSig] int GetAudioSessionControl(IntPtr a, int b, out IntPtr c);
        [PreserveSig] int GetSimpleAudioVolume(IntPtr a, int b, out IntPtr c);
        [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator list);
    }
    [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionEnumerator
    {
        [PreserveSig] int GetCount(out int n);
        [PreserveSig] int GetSession(int i, out IAudioSessionControl2 session);
    }
    [ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionControl2
    {
        [PreserveSig] int GetState(out int state); // 0 inactive, 1 active, 2 expired
        [PreserveSig] int GetDisplayName(out IntPtr s);
        [PreserveSig] int SetDisplayName(IntPtr s, IntPtr c);
        [PreserveSig] int GetIconPath(out IntPtr s);
        [PreserveSig] int SetIconPath(IntPtr s, IntPtr c);
        [PreserveSig] int GetGroupingParam(out Guid g);
        [PreserveSig] int SetGroupingParam(ref Guid g, IntPtr c);
        [PreserveSig] int RegisterAudioSessionNotification(IntPtr n);
        [PreserveSig] int UnregisterAudioSessionNotification(IntPtr n);
        [PreserveSig] int GetSessionIdentifier(out IntPtr s);
        [PreserveSig] int GetSessionInstanceIdentifier(out IntPtr s);
        [PreserveSig] int GetProcessId(out uint pid);
    }
    [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioMeterInformation { [PreserveSig] int GetPeakValue(out float peak); }

    static class Claude
    {
        // Tests: another program's exe name plays Claude, and nothing is opened through claude://.
        public static readonly string Exe = Environment.GetEnvironmentVariable("KARF_TEST_EXE") ?? "claude.exe";
        static readonly bool testing = Environment.GetEnvironmentVariable("KARF_TEST_EXE") != null;
        static readonly Dictionary<uint, bool> known = new Dictionary<uint, bool>();

        // The desktop app, not the command line tool of the same name.
        public static bool Owns(uint pid)
        {
            bool yes;
            lock (known) if (known.TryGetValue(pid, out yes)) return yes;
            string path = Native.PathOf(pid);
            yes = Path.GetFileName(path).Equals(Exe, StringComparison.OrdinalIgnoreCase) && path.IndexOf("\\claude-code\\", StringComparison.OrdinalIgnoreCase) < 0;
            lock (known) { if (known.Count > 400) known.Clear(); known[pid] = yes; }
            return yes;
        }

        public static bool InFront()
        {
            IntPtr h = Native.GetForegroundWindow();
            return h != IntPtr.Zero && Owns(Native.ProcessOf(h));
        }

        // Claude's real windows, hidden ones (closed to the tray) too; not its tooltips, menus and helpers.
        public static List<IntPtr> Windows()
        {
            var l = new List<IntPtr>();
            Native.EnumWindows((h, p) =>
            {
                if ((Native.GetWindowLong(h, -16) & 0xC00000) != 0xC00000 || (Native.GetWindowLong(h, -20) & 0x80) != 0) return true; // no caption, or a tool window
                if (Native.GetWindow(h, 4) == IntPtr.Zero && Owns(Native.ProcessOf(h))) l.Add(h);
                return true;
            }, IntPtr.Zero);
            return l;
        }
        // The one used last, minimized or not.
        public static IntPtr Window() { return Windows().FirstOrDefault(Native.IsWindowVisible); }

        // Windows keeps background programs from taking the front. Ways around it, the gentlest first.
        public static void Push(IntPtr h, int step)
        {
            if (step == 0) { Native.SetForegroundWindow(h); return; }
            if (step == 1)
            {
                // allowed while Alt is down; the unused key in between keeps the front program's menu from opening
                Native.Hold(0x12, true); Native.Press(0xE8);
                Native.SetForegroundWindow(h);
                Native.Hold(0x12, false);
                return;
            }
            // allowed while sharing the input of the program in front
            uint pid, me = Native.GetCurrentThreadId(), front = Native.GetWindowThreadProcessId(Native.GetForegroundWindow(), out pid);
            bool joined = front != 0 && front != me && Native.AttachThreadInput(me, front, true);
            Native.BringWindowToTop(h); Native.SetForegroundWindow(h);
            if (joined) Native.AttachThreadInput(me, front, false);
        }

        public static bool ToFront(Action<string> log)
        {
            int step = 0;
            bool ok = WaitFor(() =>
            {
                if (InFront()) return true;
                IntPtr h = Window();
                if (h != IntPtr.Zero)
                {
                    if (Native.IsIconic(h)) Native.ShowWindow(h, 9);
                    else if (step % 4 == 3) { Native.ShowWindow(h, 6); Native.ShowWindow(h, 9); } // a window being restored comes to the front
                    else Push(h, step % 4);
                    step++;
                }
                for (int i = 0; i < 12 && !InFront(); i++) Thread.Sleep(10);
                return InFront();
            }, 5000);
            if (!ok || step > 1) log((ok ? "in front" : "not in front") + " after " + step + " steps");
            return ok;
        }

        static bool WaitFor(Func<bool> done, int ms)
        {
            for (var w = Stopwatch.StartNew(); w.ElapsedMilliseconds < ms; Thread.Sleep(20)) if (done()) return true;
            return done();
        }

        // Claude's voice mode shortcut, sent only while a Claude window is in front; then the front goes back.
        static bool Press(Curtain curtain, Settings settings, Func<bool> effect, Action<string> log)
        {
            // the user's own held keys would change the shortcut
            WaitFor(() => !new[] { 0x10, 0x11, 0x12, 0x5B, 0x5C }.Any(k => (Native.GetAsyncKeyState(k) & 0x8000) != 0), 3000);
            var away = Stopwatch.StartNew();
            bool sent = false;
            int tries = 0;
            while (!sent && tries++ < 5)
            {
                if (!curtain.Front()) break;
                // the page takes the focus a moment after the window, and a window just restored may fall back again
                bool stays = true;
                for (int i = 0; i < 6 && stays; i++) { Thread.Sleep(12); stays = InFront(); }
                if (!stays || !Native.Press(settings.VoiceKeys())) continue;
                Thread.Sleep(40);
                // another window came in between: the keys may have gone there, so look before trying again
                sent = InFront() || WaitFor(effect, 1500);
            }
            WaitFor(effect, 600);
            curtain.GiveBack();
            log("shortcut sent: " + sent + (tries > 1 ? " (try " + tries + ")" : "") + ", front taken for " + away.ElapsedMilliseconds + " ms");
            return sent;
        }

        static bool FollowLink(string to, Action<string> log)
        {
            string link = Environment.GetEnvironmentVariable("KARF_TEST_LINK"); // tests: "program|arguments" in place of claude://
            if (testing && link == null) return true;
            try
            {
                var what = link == null ? new ProcessStartInfo(to) { UseShellExecute = true } : new ProcessStartInfo(link.Split('|')[0], link.Split('|')[1].Replace("{link}", to)) { UseShellExecute = false };
                using (Process.Start(what)) { }
                return true;
            }
            catch (Exception e) { log("link: " + e.Message); return false; }
        }

        // Opens a new chat and switches voice mode on there, out of sight. Returns null when it is on, otherwise what went wrong.
        public static string OpenVoice(Meter meter, Settings settings, Action<string> log)
        {
            if (meter.ClaudeListens()) { log("already listening"); return null; } // the shortcut would switch it off
            bool running = Window() != IntPtr.Zero;
            string session = Call.Session(settings);
            Call.On = false;
            log(session == "" ? "opening a chat" : "calling the session " + session);
            using (var curtain = new Curtain(log))
            {
                var page = Stopwatch.StartNew();
                if (!FollowLink(session == "" ? settings.Link : "claude://code/continue?session=" + session, log)) return "CLAUDE BULUNAMADI";
                if (!WaitFor(() => Window() != IntPtr.Zero, running ? 4000 : 25000)) return "CLAUDE AÇILMADI";
                if (!running) { Thread.Sleep(settings.ColdStartMs); page.Restart(); }
                if (session != "") return Call.Start(session, curtain, meter, log);
                // the link brings Claude to the front by itself: the user gets the front back while the new chat loads
                if (WaitFor(InFront, 1000)) { curtain.GiveBack(); log("front back after " + page.ElapsedMilliseconds + " ms"); }
                Thread.Sleep((int)Math.Max(0, settings.PageMs - page.ElapsedMilliseconds));
                for (int attempt = 1; attempt <= 2; attempt++)
                {
                    if (!meter.ClaudeListens() && !Press(curtain, settings, meter.ClaudeListens, log)) continue;
                    if (!WaitFor(meter.ClaudeListens, 5000)) continue;
                    Thread.Sleep(1200); // connected before the window goes away
                    return null;
                }
            }
            return "KONUŞMA MODU AÇILMADI";
        }

        // Switches voice mode off again, out of sight too.
        public static string CloseVoice(Meter meter, Settings settings, Action<string> log)
        {
            if (!meter.ClaudeListens()) return null;
            using (var curtain = new Curtain(log)) // pressing a button through Windows brings its window to the front as well
            {
                if (Call.On && Call.End(Call.Session(settings), log) && WaitFor(() => !meter.ClaudeListens(), 3000)) return null;
                return Press(curtain, settings, () => !meter.ClaudeListens(), log) && WaitFor(() => !meter.ClaudeListens(), 3000) ? null : "KONUŞMA KAPANMADI";
            }
        }
    }

    // Peaks of the microphone and of Claude's voice, 0..1, read on a thread of its own while somebody looks.
    class Meter
    {
        [ThreadStatic] static IMMDeviceEnumerator devices;
        public volatile float Mic, Voice;
        public volatile bool Listening;
        volatile bool running;

        static IMMDeviceEnumerator Devices { get { return devices ?? (devices = (IMMDeviceEnumerator)new DeviceEnumerator()); } }

        static T Open<T>(IMMDevice d) where T : class
        {
            object o; Guid g = typeof(T).GUID;
            return d.Activate(ref g, 23, IntPtr.Zero, out o) == 0 ? o as T : null;
        }

        static List<IMMDevice> Endpoints(int flow)
        {
            var l = new List<IMMDevice>();
            IMMDeviceCollection c; int n;
            if (Devices.EnumAudioEndpoints(flow, 1, out c) != 0 || c.GetCount(out n) != 0) return l;
            for (int i = 0; i < n; i++) { IMMDevice d; if (c.Item(i, out d) == 0) l.Add(d); }
            return l;
        }

        // Claude's active sessions on one side (0 playback, 1 recording), each with its device.
        static List<KeyValuePair<IMMDevice, IAudioSessionControl2>> Sessions(int flow)
        {
            var l = new List<KeyValuePair<IMMDevice, IAudioSessionControl2>>();
            foreach (IMMDevice d in Endpoints(flow))
            {
                var m = Open<IAudioSessionManager2>(d);
                IAudioSessionEnumerator e; int n;
                if (m == null || m.GetSessionEnumerator(out e) != 0 || e.GetCount(out n) != 0) continue;
                for (int i = 0; i < n; i++)
                {
                    IAudioSessionControl2 s; int state; uint pid;
                    if (e.GetSession(i, out s) != 0 || s.GetState(out state) != 0 || state != 1) continue;
                    if (s.GetProcessId(out pid) < 0 || pid == 0 || !Claude.Owns(pid)) continue;
                    l.Add(new KeyValuePair<IMMDevice, IAudioSessionControl2>(d, s));
                }
            }
            return l;
        }

        public bool ClaudeListens()
        {
            try { return Sessions(1).Count > 0; } catch (Exception) { return false; }
        }

        public static string DefaultMicrophone()
        {
            try { IMMDevice d; string id; return Devices.GetDefaultAudioEndpoint(1, 0, out d) == 0 && d.GetId(out id) == 0 ? id : ""; }
            catch (Exception) { return ""; }
        }

        static float Peak(IEnumerable<IAudioMeterInformation> list)
        {
            float top = 0;
            foreach (var m in list) { float p; if (m != null && m.GetPeakValue(out p) == 0 && p > top) top = p; }
            return top;
        }

        public void Start()
        {
            if (running) return;
            running = true;
            var t = new Thread(Run) { IsBackground = true, Name = "meter" };
            t.SetApartmentState(ApartmentState.MTA);
            t.Start();
        }
        public void Stop() { running = false; }

        void Run()
        {
            var mics = new List<IAudioMeterInformation>();
            var voices = new List<IAudioMeterInformation>();
            var age = Stopwatch.StartNew();
            bool first = true;
            while (running)
            {
                try
                {
                    if (first || age.ElapsedMilliseconds > 400)
                    {
                        first = false; age.Restart();
                        var rec = Sessions(1);
                        Listening = rec.Count > 0;
                        mics = rec.Select(s => Open<IAudioMeterInformation>(s.Key)).ToList();
                        IMMDevice d;
                        if (mics.Count == 0 && Devices.GetDefaultAudioEndpoint(1, 0, out d) == 0) mics.Add(Open<IAudioMeterInformation>(d));
                        voices = Sessions(0).Select(s => s.Value as IAudioMeterInformation).ToList();
                    }
                    Mic = Peak(mics);
                    Voice = Peak(voices);
                }
                catch (Exception) { first = true; Thread.Sleep(200); } // a device went away: look again
                Thread.Sleep(25);
            }
            Mic = Voice = 0;
        }
    }
}

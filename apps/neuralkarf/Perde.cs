// Claude takes its shortcut only while its window is in front. This keeps that out of sight: the window is made fully
// transparent for the moment, the front goes back to the user's program at once, and afterwards everything is where it
// was before (a window that was closed to the tray ends up minimized).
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
    class Curtain : IDisposable
    {
        [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint key, byte alpha, uint flags);
        [DllImport("user32.dll")] static extern bool GetLayeredWindowAttributes(IntPtr h, out uint key, out byte alpha, out uint flags);
        [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
        [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
        [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint what);
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint flags);
        struct RECT { public int l, t, r, b; }
        struct POINT { public int x, y; }

        // The veiled windows, on disk: should this program end in the middle, its next start lifts the veil.
        public static string Note = "";

        readonly Dictionary<IntPtr, int> veiled = new Dictionary<IntPtr, int>(); // window -> its extended style before
        readonly Action<string> log;
        readonly Thread watch;
        readonly IntPtr above;    // the window Claude's was right behind
        readonly bool wasShown;   // on the screen, not minimized
        readonly bool leaveAlone; // in front or in plain sight already: nothing to hide
        IntPtr user;              // the user's window
        volatile bool closing;

        public Curtain(Action<string> log)
        {
            this.log = log;
            IntPtr h = Claude.Window();
            wasShown = h != IntPtr.Zero && !Native.IsIconic(h);
            leaveAlone = Claude.InFront() || (wasShown && InPlainSight(h));
            if (wasShown) above = Above(h);
            Remember();
            log("window before: " + (h == IntPtr.Zero ? "none" : !wasShown ? "minimized" : Claude.InFront() ? "in front" : leaveAlone ? "in plain sight" : "behind others"));
            if (leaveAlone) return;
            Veil();
            watch = new Thread(() => { while (!closing) { Veil(); Thread.Sleep(5); } }) { IsBackground = true, Priority = ThreadPriority.AboveNormal };
            watch.Start(); // windows that Claude opens in the meantime
        }

        static bool InPlainSight(IntPtr h)
        {
            RECT r;
            if (!GetWindowRect(h, out r)) return false;
            int w = r.r - r.l, t = r.b - r.t;
            return new[] { new[] { 50, 50 }, new[] { 10, 12 }, new[] { 90, 12 }, new[] { 10, 88 }, new[] { 90, 88 } }
                .All(p => GetAncestor(WindowFromPoint(new POINT { x = r.l + w * p[0] / 100, y = r.t + t * p[1] / 100 }), 2) == h);
        }

        static IntPtr Above(IntPtr h)
        {
            for (IntPtr a = Native.GetWindow(h, 3); a != IntPtr.Zero; a = Native.GetWindow(a, 3))
                if (Native.IsWindowVisible(a) && (Native.GetWindowLong(a, -20) & 8) == 0) return a; // not an always-on-top one
            return IntPtr.Zero;
        }

        void Veil()
        {
            lock (veiled)
            {
                if (closing) return;
                foreach (IntPtr h in Claude.Windows().Where(w => !veiled.ContainsKey(w)))
                {
                    int ex = Native.GetWindowLong(h, -20);
                    veiled[h] = ex;
                    try { File.WriteAllLines(Note, veiled.Select(v => v.Key.ToInt64() + " " + v.Value)); } catch (Exception) { }
                    Native.SetWindowLong(h, -20, ex | 0x80000 | 0x20);
                    SetLayeredWindowAttributes(h, 0, 0, 2);
                }
            }
        }

        static void Lift(IntPtr h, int ex)
        {
            if (!IsWindow(h) || !Claude.Owns(Native.ProcessOf(h))) return;
            SetLayeredWindowAttributes(h, 0, 255, 2);
            Native.SetWindowLong(h, -20, ex & ~0x20);
        }

        // At the start: windows left transparent by a copy of this program that was ended.
        public static void Rescue()
        {
            try
            {
                if (!File.Exists(Note)) return;
                foreach (string[] l in File.ReadAllLines(Note).Select(x => x.Split(' ')).Where(x => x.Length == 2)) Lift(new IntPtr(long.Parse(l[0])), int.Parse(l[1]));
                File.Delete(Note);
            }
            catch (Exception) { }
        }

        void Remember()
        {
            IntPtr h = Native.GetForegroundWindow();
            if (h != IntPtr.Zero && !Claude.Owns(Native.ProcessOf(h))) user = h;
        }

        public bool Front()
        {
            Remember();
            return Claude.ToFront(log);
        }

        // Gives the front back, unless the user has moved on to another window already.
        public void GiveBack()
        {
            if (leaveAlone && user == IntPtr.Zero) return;
            var w = Stopwatch.StartNew();
            for (int step = 0; w.ElapsedMilliseconds < 1500 && Claude.InFront() && IsWindow(user) && !Native.IsIconic(user); step++)
            {
                Claude.Push(user, step % 3);
                Thread.Sleep(30);
            }
            if (Claude.InFront()) log("the front was not given back");
        }

        public void Dispose()
        {
            if (!leaveAlone)
            {
                IntPtr h = Claude.Window();
                GiveBack();
                if (h != IntPtr.Zero && !wasShown) { Native.ShowWindow(h, 7); Thread.Sleep(350); } // minimized; its animation ends unseen
                else if (h != IntPtr.Zero && above != IntPtr.Zero && IsWindow(above)) SetWindowPos(h, above, 0, 0, 0, 0, 0x13);
                // without a window above it is behind the user's own anyway
            }
            closing = true;
            if (watch != null) watch.Join(500);
            lock (veiled)
            {
                foreach (var v in veiled) Lift(v.Key, v.Value);
                veiled.Clear();
                try { File.Delete(Note); } catch (Exception) { }
            }
        }
    }
}

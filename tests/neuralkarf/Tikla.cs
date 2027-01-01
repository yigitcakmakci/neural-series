// Clicks the cross of the indicator of one process without touching the real mouse (KARF_TEST_CURSOR and posted messages).
// Tikla <process id> <wait ms> <cursor file>
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class Click
{
    delegate bool EnumProc(IntPtr h, IntPtr p);
    struct RECT { public int l, t, r, b; }
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr p);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    static int Main(string[] a)
    {
        SetProcessDPIAware();
        uint want = uint.Parse(a[0]); IntPtr hud = IntPtr.Zero;
        for (int i = 0; i < 100 && hud == IntPtr.Zero; i++)
        {
            EnumWindows((h, p) => { uint pid; GetWindowThreadProcessId(h, out pid); RECT q; if (pid == want && IsWindowVisible(h) && GetWindowRect(h, out q) && q.r - q.l > 400) hud = h; return true; }, IntPtr.Zero);
            Thread.Sleep(50);
        }
        if (hud == IntPtr.Zero) { Console.WriteLine("no indicator"); return 1; }
        Thread.Sleep(int.Parse(a[1]));
        RECT r; GetWindowRect(hud, out r); double k = (r.r - r.l) / 562.0; // the indicator with its margin, in DIP
        int x = (int)((16 + 530 - 26) * k), y = (int)((16 + 30) * k);
        bool through = (GetWindowLong(hud, -20) & 0x20) != 0;
        File.WriteAllText(a[2], (r.l + 200) + " " + (r.t + y)); Thread.Sleep(150);
        bool elsewhere = (GetWindowLong(hud, -20) & 0x20) != 0;
        File.WriteAllText(a[2], (r.l + x) + " " + (r.t + y)); Thread.Sleep(150);
        bool solid = (GetWindowLong(hud, -20) & 0x20) == 0;
        IntPtr at = new IntPtr((y << 16) | x);
        PostMessage(hud, 0x200, IntPtr.Zero, at); PostMessage(hud, 0x201, new IntPtr(1), at); Thread.Sleep(40); PostMessage(hud, 0x202, IntPtr.Zero, at);
        Console.WriteLine("clicks go through: " + through + ", over the waves too: " + elsewhere + ", the cross takes them: " + solid);
        return 0;
    }
}

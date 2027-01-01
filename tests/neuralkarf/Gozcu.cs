// Watches one point of the screen and writes down whenever the stand-in Claude's magenta shows there.
// Gozcu <x> <y> <log> <seconds> [cover]   cover: a grey window of its own lies over the place, never active
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

class Cover : Form
{
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams { get { var p = base.CreateParams; p.ExStyle |= 0x08000000; return p; } }
}
static class Watch
{
    [DllImport("winmm.dll")] static extern int timeBeginPeriod(int ms);
    [STAThread]
    static void Main(string[] a)
    {
        int x = int.Parse(a[0]), y = int.Parse(a[1]); double seconds = double.Parse(a[3], System.Globalization.CultureInfo.InvariantCulture);
        timeBeginPeriod(1);
        Form f = null;
        if (a.Length > 4)
        {
            f = new Cover { Text = "Örtü (Karf denemesi)", StartPosition = FormStartPosition.Manual, Left = x - 260, Top = y - 180, Width = 520, Height = 360, BackColor = Color.Gray };
            f.Show();
            for (int i = 0; i < 20; i++) { Application.DoEvents(); Thread.Sleep(15); }
        }
        var w = Stopwatch.StartNew(); bool seen = false; double since = 0, total = 0; int n = 0;
        using (var b = new Bitmap(1, 1)) using (var g = Graphics.FromImage(b)) using (var o = new StreamWriter(a[2], false))
        {
            while (w.Elapsed.TotalSeconds < seconds)
            {
                g.CopyFromScreen(x, y, 0, 0, new Size(1, 1)); n++;
                Color c = b.GetPixel(0, 0); bool now = c.R > 150 && c.B > 150 && c.G < 90;
                if (now != seen) { if (now) since = w.Elapsed.TotalSeconds; else { total += w.Elapsed.TotalSeconds - since; o.WriteLine(DateTime.Now.ToString("HH:mm:ss.fff") + " was visible for " + ((w.Elapsed.TotalSeconds - since) * 1000).ToString("0") + " ms"); } seen = now; }
                Application.DoEvents(); Thread.Sleep(2);
            }
            if (seen) o.WriteLine("still visible at the end, since " + ((w.Elapsed.TotalSeconds - since) * 1000).ToString("0") + " ms");
            o.WriteLine("looked " + n + " times, every " + (seconds * 1000 / n).ToString("0") + " ms");
        }
    }
}

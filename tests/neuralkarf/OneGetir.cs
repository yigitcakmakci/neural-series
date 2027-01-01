// Brings a stand-in Claude window to the front from a program without any right to do so, several times.
using System;
using System.Diagnostics;
using System.Threading;
using NeuralKarf;

namespace NeuralKarf { class Settings { public string Link = ""; public int PageMs = 0, ColdStartMs = 0; public ushort[] VoiceKeys() { return new ushort[0]; } } }
static class Test
{
    static int Main(string[] a)
    {
        Environment.SetEnvironmentVariable("KARF_TEST_EXE", "SahteClaude.exe");
        var p = Process.Start(new ProcessStartInfo(a[0], "\"" + a[1] + "\"") { UseShellExecute = false });
        int bad = 0;
        try
        {
            Thread.Sleep(900);
            IntPtr h = Claude.Window();
            for (int i = 1; i <= 4; i++)
            {
                // the window in front may start another one in front of itself
                if (Claude.InFront()) { Native.Press(0x74); for (int t = 0; t < 30 && Claude.InFront(); t++) Thread.Sleep(50); Thread.Sleep(300); }
                bool before = Claude.InFront();
                string said = ""; var w = Stopwatch.StartNew();
                bool ok = Claude.ToFront(s => said = s);
                Console.WriteLine("round " + i + ": was in front " + before + ", " + said + ", " + w.ElapsedMilliseconds + " ms");
                if (!ok) bad++;
            }
        }
        finally { p.Kill(); }
        return bad;
    }
}

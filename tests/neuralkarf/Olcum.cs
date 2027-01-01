// How well "Karf" is told from other words, with the program's own code from the microphone stream to the verdict.
//   Olcum <temiz|normal|kisik> <seed> <sensitivity> <lesson clips> <clips> [<clips>...]     (patterns with a folder)
// The clips (one synthetic Turkish voice, see sesler.ps1) are played in a simulated room with noise: normal speech, or
// quiet speech as at night. The lesson is always taught in the normal voice.
using System; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Linq; using System.Speech.AudioFormat; using System.Speech.Recognition; using System.Threading; using NeuralKarf;
namespace NeuralKarf { class Settings { public string Link = "", Session = ""; public bool Computer = false; public int PageMs = 0, ColdStartMs = 0; public ushort[] VoiceKeys() { return new ushort[0]; } } }
static class Measure
{
    static byte[] Pcm(string f) { var b = File.ReadAllBytes(f); int i = 12; while (i < b.Length - 8) { int n = BitConverter.ToInt32(b, i + 4); if (b[i] == 'd' && b[i + 1] == 'a') return b.Skip(i + 8).Take(Math.Min(n, b.Length - i - 8)).ToArray(); i += 8 + n; } return new byte[0]; }

    // All clips one after another, 0.8 s apart; starts gets the second each one begins at.
    static byte[] Room(string[] files, string cond, Random rnd, List<double> starts)
    {
        var all = new List<float>(new float[24000]);
        foreach (string f in files)
        {
            starts.Add(all.Count / 16000.0);
            float[] s = Mfcc.FromPcm16(Pcm(f));
            double peak = s.Max(v => Math.Abs(v)) + 1e-6, level = cond == "temiz" ? 0.5 : cond == "normal" ? 0.10 + 0.15 * rnd.NextDouble() : 0.018 + 0.025 * rnd.NextDouble();
            double tilt = cond == "temiz" ? 0 : (rnd.NextDouble() - 0.5) * 1.2, prev = 0, wet = cond == "temiz" ? 0 : 0.25 + 0.35 * rnd.NextDouble(), t60 = 0.15 + 0.25 * rnd.NextDouble();
            var x = new double[s.Length + 4800];
            for (int i = 0; i < s.Length; i++) { double v = s[i] / peak * level; x[i] = (v + tilt * prev) / (1 + Math.Abs(tilt) * 0.6); prev = v; }
            if (wet > 0) for (int k = 0; k < 60; k++) { int d = (int)(16000 * (0.004 + t60 * 0.6 * rnd.NextDouble() * rnd.NextDouble())); double g = wet * 0.35 * Math.Exp(-6.9 * d / 16000 / t60) * (rnd.Next(2) * 2 - 1); for (int i = x.Length - 1; i >= d; i--) if (i - d < s.Length) x[i] += g * s[i - d] / peak * level; }
            all.AddRange(x.Select(v => (float)v)); all.AddRange(new float[12800]);
        }
        double noise = cond == "temiz" ? 0.0005 : 0.0016, lp = 0;
        var mic = new float[all.Count];
        for (int i = 0; i < mic.Length; i++) { lp = 0.85 * lp + 0.15 * (rnd.NextDouble() * 2 - 1); mic[i] = (float)(all[i] + noise * (3.2 * lp + 0.3 * Math.Sin(2 * Math.PI * 100 * i / 16000.0) + 0.35 * (rnd.NextDouble() * 2 - 1))); }
        var pcm = new byte[mic.Length * 2]; int w = 0;
        new Raiser().Process(mic, mic.Length, z => { short q = (short)Math.Max(-32768, Math.Min(32767, z * 32768)); pcm[w++] = (byte)q; pcm[w++] = (byte)(q >> 8); });
        return pcm;
    }

    static void Hear(byte[] pcm, Action<RecognitionResult, double> on)
    {
        using (var e = Recognizer.Create())
        {
            var done = new ManualResetEvent(false);
            Action<RecognitionResult> heard = r => { if (r != null && r.Audio != null) on(r, r.Audio.AudioPosition.TotalSeconds + r.Audio.Duration.TotalSeconds / 2); };
            e.SpeechRecognized += (s, a) => heard(a.Result); e.SpeechRecognitionRejected += (s, a) => heard(a.Result); e.RecognizeCompleted += (s, a) => done.Set();
            e.SetInputToAudioStream(new MemoryStream(pcm), new SpeechAudioFormatInfo(16000, AudioBitsPerSample.Sixteen, AudioChannel.Mono));
            e.RecognizeAsync(RecognizeMode.Multiple); done.WaitOne();
        }
    }
    static string[] Files(string p) { return Directory.GetFiles(Path.GetDirectoryName(p), Path.GetFileName(p)).OrderBy(x => x).ToArray(); }

    static void Main(string[] a)
    {
        var inv = CultureInfo.InvariantCulture; var rnd = new Random(int.Parse(a[1])); double sense = double.Parse(a[2], inv);
        var j = new Judge(); var t0 = new List<double>(); var taken = new HashSet<int>();
        Hear(Room(Files(a[3]), "normal", rnd, t0), (r, t) => { int i = t0.FindLastIndex(x => x <= t + 0.1); Candidate c = j.Weigh(r); if (i >= 0 && c != null && c.Features != null && taken.Add(i)) j.Voice.Samples.Add(c.Features); });
        string[] files = a.Skip(4).SelectMany(Files).ToArray(); var starts = new List<double>();
        byte[] pcm = Room(files, a[0], rnd, starts);
        var yes = new HashSet<int>(); var again = new HashSet<int>(); var misses = new List<string>();
        Hear(pcm, (r, t) =>
        {
            Candidate c = j.Weigh(r); if (c == null || c.Distance >= 99) return;
            int i = Math.Max(0, starts.FindLastIndex(x => x <= t + 0.05));
            j.Decide(c, sense, t);
            if (!c.Accepted) { misses.Add(Path.GetFileNameWithoutExtension(files[i]) + " " + c.Distance.ToString("0.00", inv)); return; }
            j.Taken(c); if (c.Again) again.Add(i); else yes.Add(i);
        });
        again.ExceptWith(yes);
        Console.WriteLine(string.Format(inv, "{0} seed {1} sens {2}: lesson {3}, limit {4:0.000} | accepted {5} + {6} by calling again, of {7} clips in {8:0.0} min | {9}", a[0], a[1], a[2], j.Voice.Samples.Count, j.Voice.Limit(Judge.Factor) + sense, yes.Count, again.Count, files.Length, pcm.Length / 1920000.0,
            Environment.GetEnvironmentVariable("WHICH") == null ? "" : string.Join(" ", yes.Concat(again).Select(i => Path.GetFileNameWithoutExtension(files[i])))));
    }
}

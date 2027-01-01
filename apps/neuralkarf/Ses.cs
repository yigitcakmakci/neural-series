// The user's own "Karf": every candidate the recognizer reports is compared with a few recordings of the user saying
// it (MFCC features, dynamic time warping). Only the features are kept on disk, never the sound itself.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;

namespace NeuralKarf
{
    static class Mfcc
    {
        public const int Rate = 16000;
        const int Win = 400, Hop = 160, Fft = 512, Mels = 26, Ceps = 12;
        public const int Dim = Ceps;
        static readonly float[] window = new float[Win];
        static readonly float[][] mel = new float[Mels][];

        static Mfcc()
        {
            for (int i = 0; i < Win; i++) window[i] = (float)(0.54 - 0.46 * Math.Cos(2 * Math.PI * i / (Win - 1)));
            Func<double, double> toMel = f => 2595 * Math.Log10(1 + f / 700), toHz = m => 700 * (Math.Pow(10, m / 2595) - 1);
            double lo = toMel(150), hi = toMel(7000);
            double[] p = Enumerable.Range(0, Mels + 2).Select(i => toHz(lo + (hi - lo) * i / (Mels + 1)) * Fft / Rate).ToArray();
            for (int m = 0; m < Mels; m++)
            {
                mel[m] = new float[Fft / 2 + 1];
                for (int k = 0; k <= Fft / 2; k++)
                {
                    double v = k <= p[m + 1] ? (k - p[m]) / (p[m + 1] - p[m]) : (p[m + 2] - k) / (p[m + 2] - p[m + 1]);
                    mel[m][k] = (float)Math.Max(0, v);
                }
            }
        }

        public static float[] FromPcm16(byte[] b)
        {
            var s = new float[b.Length / 2];
            for (int i = 0; i < s.Length; i++) s[i] = BitConverter.ToInt16(b, i * 2) / 32768f;
            return s;
        }

        // The recognizer picks the format of the microphone; the features want 16 kHz.
        public static float[] Resample(float[] s, int rate)
        {
            if (rate == Rate || s.Length < 2) return s;
            double step = (double)rate / Rate;
            var o = new float[(int)((s.Length - 1) / step)];
            for (int i = 0; i < o.Length; i++)
            {
                double from = i * step, to = from + Math.Max(1, step);
                double sum = 0, weight = 0;
                for (int k = (int)from; k <= (int)to && k < s.Length; k++) { double w = Math.Max(0, 1 - Math.Abs(k - from) / Math.Max(1, step)); sum += s[k] * w; weight += w; }
                o[i] = weight > 0 ? (float)(sum / weight) : 0;
            }
            return o;
        }

        public static void Transform(double[] re, double[] im)
        {
            int n = re.Length;
            for (int i = 1, j = 0; i < n; i++)
            {
                int bit = n >> 1;
                for (; (j & bit) != 0; bit >>= 1) j ^= bit;
                j ^= bit;
                if (i < j) { double t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
            }
            for (int len = 2; len <= n; len <<= 1)
            {
                double a = -2 * Math.PI / len, wr = Math.Cos(a), wi = Math.Sin(a);
                for (int i = 0; i < n; i += len)
                {
                    double cr = 1, ci = 0;
                    for (int k = 0; k < len / 2; k++)
                    {
                        int u = i + k, v = u + len / 2;
                        double xr = re[v] * cr - im[v] * ci, xi = re[v] * ci + im[v] * cr;
                        re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi;
                        double t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
                    }
                }
            }
        }

        // frames x Dim: cepstra of the voiced part, each normalized over the clip. Made for quiet speech: the room's own
        // level is taken off every band, and what lies 25 dB under the loudest band counts as silence, so that noise
        // does not take part in the comparison.
        public static float[][] Features(float[] s)
        {
            int n = (s.Length - Win) / Hop + 1;
            if (n < 8) return null;
            var m = new double[n][];
            var re = new double[Fft]; var im = new double[Fft];
            for (int f = 0; f < n; f++)
            {
                Array.Clear(re, 0, Fft); Array.Clear(im, 0, Fft);
                for (int k = 0; k < Win; k++) { int at = f * Hop + k; re[k] = (s[at] - 0.97 * (at > 0 ? s[at - 1] : 0)) * window[k]; }
                Transform(re, im);
                m[f] = new double[Mels];
                for (int b = 0; b < Mels; b++) for (int k = 0; k <= Fft / 2; k++) if (mel[b][k] > 0) m[f][b] += mel[b][k] * (re[k] * re[k] + im[k] * im[k]);
            }
            double[] room = Enumerable.Range(0, Mels).Select(b => m.Select(f => f[b]).OrderBy(v => v).Take(Math.Max(2, n / 8)).Average()).ToArray();
            double top = m.Max(f => f.Max());
            double[] e = m.Select(f => 10 * Math.Log10(f.Select((v, b) => Math.Max(v - 1.5 * room[b], 0)).Sum() + 1e-12)).ToArray();
            double loud = e.Max() - 24;
            int from = Math.Max(0, Array.FindIndex(e, v => v > loud) - 2), to = Math.Min(n - 1, Array.FindLastIndex(e, v => v > loud) + 3);
            if (to - from < 10) return null;
            double floor = top * Math.Pow(10, -2.5) + 1e-12;
            var o = new float[to - from + 1][];
            for (int f = 0; f < o.Length; f++)
            {
                double[] log = m[from + f].Select((v, b) => Math.Log(Math.Max(v - room[b], 0) + floor)).ToArray();
                o[f] = new float[Dim];
                for (int q = 1; q <= Dim; q++) { double a = 0; for (int b = 0; b < Mels; b++) a += log[b] * Math.Cos(Math.PI * q * (b + 0.5) / Mels); o[f][q - 1] = (float)a; }
            }
            for (int d = 0; d < Dim; d++)
            {
                double mean = o.Average(f => f[d]), dev = Math.Sqrt(o.Average(f => (f[d] - mean) * (f[d] - mean))) + 1e-3;
                foreach (float[] f in o) f[d] = (float)((f[d] - mean) / dev);
            }
            return o;
        }

        // Mean distance per step along the best alignment; lengths that differ too much never match.
        public static double Distance(float[][] a, float[][] b)
        {
            int n = a.Length, m = b.Length;
            if (n > m * 2.2 || m > n * 2.2) return 99;
            var prev = new double[m + 1]; var cur = new double[m + 1];
            for (int j = 1; j <= m; j++) prev[j] = double.MaxValue / 4;
            for (int i = 1; i <= n; i++)
            {
                cur[0] = double.MaxValue / 4;
                for (int j = 1; j <= m; j++)
                {
                    double d = 0;
                    float[] x = a[i - 1], y = b[j - 1];
                    for (int k = 0; k < Dim; k++) { double v = x[k] - y[k]; d += v * v; }
                    d = Math.Sqrt(d / Dim);
                    cur[j] = Math.Min(prev[j - 1] + 2 * d, Math.Min(prev[j], cur[j - 1]) + d);
                }
                var t = prev; prev = cur; cur = t;
                prev[0] = double.MaxValue / 4;
            }
            return prev[m] / (n + m);
        }
    }

    // The recordings of one user, as features: the lesson, and later calls that led to a conversation.
    class VoicePrint
    {
        public const int Wanted = 5, MostLater = 8;
        public readonly List<float[][]> Samples = new List<float[][]>(), Later = new List<float[][]>();
        public bool Ready { get { return Samples.Count >= 3; } }

        // The mean distance to the two nearest recordings (the smaller, the more alike); 99 when nothing fits.
        public double Score(float[][] f)
        {
            if (f == null || Samples.Count == 0) return 99;
            return Samples.Concat(Later).Select(s => Mfcc.Distance(f, s)).OrderBy(d => d).Take(2).Average();
        }

        static double Nearest(float[][] s, IEnumerable<float[][]> all) { return all.Where(o => o != s).Select(o => Mfcc.Distance(s, o)).OrderBy(d => d).Take(2).Average(); }

        // How far the recordings of the lesson are from each other sets the limit, inside sane bounds.
        public double Limit(double factor)
        {
            if (!Ready) return 0;
            return Math.Min(MaxLimit, Math.Max(MinLimit, Samples.Average(s => Nearest(s, Samples)) * factor));
        }
        // Measured with one synthetic voice in a simulated room, loud and quiet, among 130 words that come close (harf, kafa,
        // kalp, kahve...): one of them gets in at 0.59, five at 0.63; the recordings are about 0.46 apart, a real voice more.
        public static double MinLimit = 0.60, MaxLimit = 0.72;

        // Takes out recordings that are unlike all the others (a cough, another word); learning then goes on.
        public void DropOdd()
        {
            double middle = Samples.Select(s => Nearest(s, Samples)).OrderBy(d => d).ElementAt(Samples.Count / 2);
            List<float[][]> odd = Samples.Where(s => Nearest(s, Samples) > Math.Max(0.75, middle * 1.5)).ToList();
            Samples.RemoveAll(odd.Contains);
        }

        // A call that was right joins the recordings: the voice of the night, of the morning, of another microphone.
        public void Add(float[][] f)
        {
            if (f == null) return;
            Later.Add(f);
            while (Later.Count > MostLater) Later.RemoveAt(0);
        }

        static string Line(float[][] s) { return string.Join(";", s.Select(f => string.Join(",", f.Select(v => v.ToString("0.###", CultureInfo.InvariantCulture))))); }
        static float[][] Parse(string l) { return l.Split(';').Select(f => f.Split(',').Select(v => float.Parse(v, CultureInfo.InvariantCulture)).ToArray()).ToArray(); }
        static readonly string Head = "karf-ses 2 " + Mfcc.Dim;

        public void Save(string file)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(file));
            File.WriteAllLines(file + ".tmp", new[] { Head }.Concat(Samples.Select(Line)).Concat(Later.Select(s => "+" + Line(s))));
            if (File.Exists(file)) File.Delete(file);
            File.Move(file + ".tmp", file);
        }

        public static VoicePrint Load(string file)
        {
            var p = new VoicePrint();
            try
            {
                string[] lines = File.ReadAllLines(file);
                if (lines[0] != Head) return p; // made by an older version: learn again
                foreach (string l in lines.Skip(1).Where(x => x != "")) if (l[0] == '+') p.Later.Add(Parse(l.Substring(1))); else p.Samples.Add(Parse(l));
            }
            catch (Exception) { p.Samples.Clear(); p.Later.Clear(); } // no recordings yet, or an unreadable file: learn again
            return p;
        }
    }
}

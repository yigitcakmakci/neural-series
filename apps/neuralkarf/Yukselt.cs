// Cleans and raises the sound before the recognizer hears it. At night "Karf" is said softly, and the recognizer does not
// even notice it then. First the room's steady noise is taken out (its level is learned in every band from the quiet
// moments), then quiet speech is brought up to the level the recognizer likes.
using System;

namespace NeuralKarf
{
    class Raiser
    {
        const int Fft = 512, Hop = 128, Bands = Fft / 2 + 1, Ahead = 15; // 8 ms steps; the gain sees 120 ms ahead
        public static double Target = 0.35, MostGain = 12, Floor = 0.3, Over = 1.2; // measured: stronger cleaning or more gain loses words
        static readonly double[] window = new double[Fft];
        readonly double[] ring = new double[Fft], sum = new double[Fft], re = new double[Fft], im = new double[Fft];
        readonly double[] noise = new double[Bands], smooth = new double[Bands], low = new double[Bands], keep = new double[Bands];
        readonly float[][] wait = new float[Ahead][];
        int fresh, at, steps;
        double peak = 0.02, gain = 1, lastIn, lastOut;

        static Raiser() { for (int i = 0; i < Fft; i++) window[i] = Math.Sqrt(0.5 - 0.5 * Math.Cos(2 * Math.PI * i / Fft)); }
        public Raiser() { for (int i = 0; i < Ahead; i++) wait[i] = new float[Hop]; for (int b = 0; b < Bands; b++) keep[b] = 1; }

        // 16 kHz in, as many samples out, 160 ms later.
        public void Process(float[] s, int count, Action<float> put)
        {
            for (int i = 0; i < count; i++)
            {
                double y = s[i] - lastIn + 0.965 * lastOut; // hum and rumble below about 90 Hz go at once
                lastIn = s[i]; lastOut = y;
                ring[Fft - Hop + fresh++] = y;
                if (fresh == Hop) { fresh = 0; Step(put); }
            }
        }

        void Step(Action<float> put)
        {
            for (int i = 0; i < Fft; i++) { re[i] = ring[i] * window[i]; im[i] = 0; }
            Array.Copy(ring, Hop, ring, 0, Fft - Hop);
            Mfcc.Transform(re, im);
            steps++;
            for (int b = 0; b < Bands; b++)
            {
                double p = re[b] * re[b] + im[b] * im[b];
                smooth[b] = steps == 1 ? p : 0.85 * smooth[b] + 0.15 * p;
                // the noise: the lowest level of the last seconds
                if (steps == 1) { noise[b] = p; low[b] = p; }
                low[b] = Math.Min(low[b], smooth[b]);
                if (steps % 125 == 0) { noise[b] = Math.Max(low[b] * 1.6, 1e-12); low[b] = smooth[b]; }
                else if (smooth[b] < noise[b]) noise[b] = 0.9 * noise[b] + 0.1 * smooth[b];
                double g = Math.Max(Floor, 1 - Over * noise[b] / Math.Max(p, 1e-15));
                keep[b] = g > keep[b] ? 0.3 * keep[b] + 0.7 * g : 0.6 * keep[b] + 0.4 * g;
            }
            for (int b = 0; b < Fft; b++) { double g = keep[b <= Fft / 2 ? b : Fft - b]; re[b] *= g; im[b] *= -g; } // back again: the conjugate
            Mfcc.Transform(re, im);
            for (int i = 0; i < Fft; i++) sum[i] += re[i] / Fft * window[i] * (2.0 * Hop / Fft);
            var now = new float[Hop];
            double top = 0;
            for (int i = 0; i < Hop; i++) { now[i] = (float)sum[i]; top = Math.Max(top, Math.Abs(sum[i])); }
            Array.Copy(sum, Hop, sum, 0, Fft - Hop); Array.Clear(sum, Fft - Hop, Hop);
            Turn(now, top, put);
        }

        // The gain follows the loudest sound of the last seconds.
        void Turn(float[] now, double top, Action<float> put)
        {
            peak = Math.Max(top, peak * 0.998);
            double want = Math.Max(0.5, Math.Min(MostGain, Target / Math.Max(peak, 1e-5))), from = gain;
            gain += (want - gain) * (want < gain ? 0.35 : 0.03);
            float[] o = wait[at];
            for (int i = 0; i < Hop; i++)
            {
                double v = o[i] * (from + (gain - from) * i / Hop);
                put((float)(Math.Abs(v) < 0.8 ? v : Math.Sign(v) * (0.8 + 0.2 * Math.Tanh((Math.Abs(v) - 0.8) / 0.2))));
            }
            wait[at] = now;
            at = (at + 1) % Ahead;
        }
    }
}

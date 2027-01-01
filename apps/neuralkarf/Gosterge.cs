// The indicator at the top of the main screen: a small chamfered Neural device whose screen shows the speech waves.
// Cyan while the user speaks, yellow while Claude does. Clicks go through it and it never takes the focus.
using System;
using System.Globalization;
using System.IO;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace NeuralKarf
{
    class Theme
    {
        public Color Accent, Accent2, FrameEnd, Band, BandInk, Screen, Ink, Dim, Scan;
        static Color C(string s) { return (Color)ColorConverter.ConvertFromString(s); }
        static Theme Make(string accent, string accent2, string end, string band, string bandInk, string screen, string ink, string dim, string scan)
        {
            return new Theme { Accent = C(accent), Accent2 = C(accent2), FrameEnd = C(end), Band = C(band), BandInk = C(bandInk), Screen = C(screen), Ink = C(ink), Dim = C(dim), Scan = C(scan) };
        }

        // The series theme (%APPDATA%\NeuralSeries\theme.json), so the indicator changes with the other programs.
        public static Theme Current()
        {
            string name = Environment.GetEnvironmentVariable("KARF_TEST_THEME");
            if (name == null)
            {
                try { name = Regex.Match(File.ReadAllText(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "NeuralSeries", "theme.json")), "\"theme\"\\s*:\\s*\"(\\w+)\"").Groups[1].Value; }
                catch (Exception) { name = ""; }
            }
            switch (name)
            {
                case "ice": return Make("#00f0ff", "#ff4fd8", "#7b61ff", "#00f0ff", "#04121a", "#050b12", "#e4f4ff", "#7690a8", "#1200f0ff");
                case "alarm": return Make("#ff2a4f", "#fcee0a", "#fcee0a", "#ff2a4f", "#0a0a0c", "#0a0507", "#f2e7e3", "#9a7f86", "#12ff2a4f");
                case "daylight": return Make("#0a0a0c", "#007f8c", "#ff2a4f", "#0a0a0c", "#fcee0a", "#fffce6", "#141414", "#5f5a24", "#0b000000");
                default: return Make("#fcee0a", "#00f0ff", "#ff2a4f", "#fcee0a", "#0a0a0c", "#05070c", "#ebe8d8", "#7d84a0", "#1200f0ff");
            }
        }
    }

    class HudView : FrameworkElement
    {
        public const double W = 530, H = 60, Pad = 16, Cut = 16;
        const double Left = 104, Right = 178; // the last 30 are for the cross
        public string Label = "", Hint = "";
        public bool Alarm, Cross, CrossHot; // the cross ends the conversation
        public double Mic, Voice;         // 0..1, already on a loudness scale
        public double Reveal;             // 0 hidden above the edge, 1 in place
        public double Clock;              // seconds
        readonly double[] trail = new double[40]; // recent loudness, from the middle outwards
        double level, who, trailAge;
        Theme theme = Theme.Current();
        static readonly FontFamily font = new FontFamily(new Uri("file:///" + Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "yazi").Replace('\\', '/') + "/"), "./#Karf Petch, ./#Karf Petch Ek, Bahnschrift, Segoe UI");

        public HudView() { Width = W + Pad * 2; Height = H + Pad * 2; }
        public void Refresh() { theme = Theme.Current(); }

        public static double Loudness(double peak) { return Math.Max(0, Math.Min(1, (20 * Math.Log10(peak + 1e-6) + 46) / 40)); }

        public void Advance(double dt)
        {
            Clock += dt;
            double now = Math.Max(Mic, Voice);
            level += (now - level) * Math.Min(1, dt * (now > level ? 26 : 7));
            if (now > 0.08) who += ((Voice > Mic ? 1 : 0) - who) * Math.Min(1, dt * 10);
            for (trailAge += dt; trailAge > 0.016; trailAge -= 0.016)
            {
                Array.Copy(trail, 0, trail, 1, trail.Length - 1);
                trail[0] = level;
            }
            InvalidateVisual();
        }

        static Color Blend(Color a, Color b, double t)
        {
            return Color.FromRgb((byte)(a.R + (b.R - a.R) * t), (byte)(a.G + (b.G - a.G) * t), (byte)(a.B + (b.B - a.B) * t));
        }
        static Brush Solid(Color c, double alpha) { var b = new SolidColorBrush(Color.FromArgb((byte)(c.A * alpha), c.R, c.G, c.B)); b.Freeze(); return b; }

        static Geometry Plate(double x, double y, double w, double h, double cut)
        {
            var g = new StreamGeometry();
            using (var c = g.Open())
            {
                c.BeginFigure(new Point(x, y), true, true);
                c.PolyLineTo(new[] { new Point(x + w - cut, y), new Point(x + w, y + cut), new Point(x + w, y + h), new Point(x + cut, y + h), new Point(x, y + h - cut) }, true, false);
            }
            g.Freeze();
            return g;
        }

        FormattedText Text(string s, double size, FontWeight weight, Brush brush)
        {
            return new FormattedText(s, CultureInfo.GetCultureInfo("tr-TR"), FlowDirection.LeftToRight, new Typeface(font, FontStyles.Normal, weight, FontStretches.Normal), size, brush, 1.0);
        }

        protected override void OnRender(DrawingContext dc)
        {
            double show = Math.Max(0, Math.Min(1, Reveal));
            if (show <= 0) return;
            double flicker = show < 1 && ((int)(Clock * 30) % 3) == 0 ? 0.55 : 1;
            dc.PushOpacity(show * flicker);
            double ease = 1 - Math.Pow(1 - show, 3);
            dc.PushTransform(new TranslateTransform(Pad, Pad - (1 - ease) * (H + Pad)));

            Color one = Alarm ? theme.FrameEnd : theme.Accent, wave = Alarm ? theme.FrameEnd : Blend(theme.Accent2, theme.Accent == theme.Ink ? theme.FrameEnd : theme.Accent, who);
            // a soft halo that breathes with the voice
            for (int i = 14; i >= 1; i--)
                dc.DrawGeometry(null, new Pen(Solid(wave, (0.010 + 0.022 * level) * (15 - i) / 7), i * 2), Plate(0, 0, W, H, Cut));
            var frame = new LinearGradientBrush(new GradientStopCollection { new GradientStop(one, 0), new GradientStop(one, 0.58), new GradientStop(theme.FrameEnd, 1) }, new Point(0, 0), new Point(1, 1));
            dc.DrawGeometry(frame, null, Plate(0, 0, W, H, Cut));
            Geometry inner = Plate(2, 2, W - 4, H - 4, Cut - 1.2);
            dc.DrawGeometry(Solid(theme.Screen, 0.96), null, inner);
            dc.PushClip(inner);

            Waves(dc, wave);
            for (double y = 2; y < H; y += 3) dc.DrawRectangle(Solid(theme.Scan, 1), null, new Rect(0, y, W, 1));
            double beam = Clock % 7 / 7 * (H + 60) - 40;
            dc.DrawRectangle(new LinearGradientBrush(new GradientStopCollection { new GradientStop(Color.FromArgb(0, wave.R, wave.G, wave.B), 0), new GradientStop(Color.FromArgb(24, wave.R, wave.G, wave.B), 0.7), new GradientStop(Color.FromArgb(0, wave.R, wave.G, wave.B), 1) }, new Point(0, 0), new Point(0, 1)), null, new Rect(Left - 14, beam, W - Left + 14, 34));

            // the model band, over the frame so that no seam shows
            dc.Pop();
            dc.PushClip(Plate(0, 0, W, H, Cut));
            var band = new StreamGeometry();
            using (var c = band.Open())
            {
                c.BeginFigure(new Point(0, 0), true, true);
                c.PolyLineTo(new[] { new Point(Left - 2, 0), new Point(Left - 14, H), new Point(0, H) }, true, false);
            }
            Color bandColor = Alarm ? theme.FrameEnd : theme.Band;
            Brush bandInk = Solid(theme.BandInk, 1);
            dc.DrawGeometry(Solid(bandColor, 1), null, band);
            dc.DrawText(Text("KARF", 25, FontWeights.Bold, bandInk), new Point(14, 5));
            dc.DrawText(Text("KF-1", 10.5, FontWeights.Bold, bandInk), new Point(21, 37));
            dc.PushClip(new RectangleGeometry(new Rect(49, 40, 32, 8)));
            for (double x = 40; x < 96; x += 8)
            {
                var stripe = new StreamGeometry();
                using (var c = stripe.Open()) { c.BeginFigure(new Point(x, 48), true, true); c.PolyLineTo(new[] { new Point(x + 4, 48), new Point(x + 12, 40), new Point(x + 8, 40) }, true, false); }
                dc.DrawGeometry(bandInk, null, stripe);
            }
            dc.Pop();

            // what it is doing
            double tx = W - Right + 8;
            dc.DrawRectangle(Solid(theme.Dim, 0.35), null, new Rect(tx - 10, 14, 1, H - 28));
            FormattedText label = Text(Label, 14, FontWeights.Bold, Solid(Alarm ? theme.FrameEnd : wave, 1));
            label.MaxTextWidth = Right - 50; label.MaxLineCount = 2; label.LineHeight = 15;
            FormattedText hint = Text(Hint, 10.5, FontWeights.SemiBold, Solid(theme.Dim, 1));
            hint.MaxTextWidth = Right - 50; hint.MaxLineCount = 1; hint.Trimming = TextTrimming.CharacterEllipsis;
            double total = label.Height + (Hint == "" ? 0 : hint.Height + 1);
            dc.DrawText(label, new Point(tx, (H - total) / 2));
            if (Hint != "") dc.DrawText(hint, new Point(tx, (H - total) / 2 + label.Height + 1));
            if (Cross)
            {
                Rect r = CrossArea;
                Color c = CrossHot ? theme.FrameEnd : theme.Dim;
                dc.DrawGeometry(Solid(c, CrossHot ? 1 : 0.16), new Pen(Solid(c, 0.9), 1), Plate(r.X, r.Y, r.Width, r.Height, 6));
                var pen = new Pen(Solid(CrossHot ? Colors.White : theme.Ink, 1), 2);
                dc.DrawLine(pen, new Point(r.X + 7, r.Y + 7), new Point(r.Right - 7, r.Bottom - 7));
                dc.DrawLine(pen, new Point(r.Right - 7, r.Y + 7), new Point(r.X + 7, r.Bottom - 7));
            }
            dc.Pop(); dc.Pop(); dc.Pop();
        }
        static Rect CrossArea { get { return new Rect(W - 38, (H - 24) / 2, 24, 24); } }
        public bool OverCross(Point p) { Rect r = CrossArea; r.Offset(Pad, Pad); r.Inflate(4, 4); return Cross && Reveal >= 1 && r.Contains(p); }

        void Waves(DrawingContext dc, Color color)
        {
            double x0 = Left + 2, x1 = W - Right - 8, mid = H / 2;
            const int N = 90;
            double[] freq = { 3.1, 4.7, 2.3 }, speed = { 1.5, -1.1, 0.8 }, alpha = { 1, 0.45, 0.28 }, size = { 1, 0.72, 0.5 };
            dc.DrawRectangle(Solid(color, 0.16), null, new Rect(x0, mid - 0.5, x1 - x0, 1));
            for (int k = 2; k >= 0; k--)
            {
                var g = new StreamGeometry();
                using (var c = g.Open())
                {
                    for (int i = 0; i <= N; i++)
                    {
                        double u = (double)i / N, d = Math.Abs(u - 0.5) * 2;
                        double at = d * (trail.Length - 2);
                        double loud = trail[(int)at] + (trail[(int)at + 1] - trail[(int)at]) * (at - (int)at);
                        double edge = Math.Pow(Math.Cos(d * Math.PI / 2), 1.2);
                        double amp = (1.4 + 28 * loud) * edge * size[k];
                        double y = mid + amp * Math.Sin(2 * Math.PI * (freq[k] * u + speed[k] * Clock)) * (0.72 + 0.28 * Math.Sin(2 * Math.PI * (freq[k] * 2.9 * u - speed[k] * 1.7 * Clock)));
                        var p = new Point(x0 + (x1 - x0) * u, y);
                        if (i == 0) c.BeginFigure(p, false, false); else c.LineTo(p, true, true);
                    }
                }
                g.Freeze();
                dc.DrawGeometry(null, new Pen(Solid(color, 0.10 * alpha[k]), 9), g);
                dc.DrawGeometry(null, new Pen(Solid(color, 0.24 * alpha[k]), 4.5), g);
                dc.DrawGeometry(null, new Pen(Solid(k == 0 ? Blend(color, Colors.White, theme.Screen.R > 128 ? 0 : 0.35) : color, alpha[k]), k == 0 ? 1.9 : 1.3), g);
            }
        }
    }

    class Hud : Window
    {
        readonly HudView view = new HudView();
        readonly Meter meter;
        bool wanted;
        TimeSpan last;
        public Func<string> LiveLabel; // asked on every frame while set
        public Action Ended = delegate { };
        public bool Cross { set { view.Cross = value; } }
        [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool GetCursorPos(out CursorAt p);
        struct CursorAt { public int x, y; }

        public Hud(Meter meter)
        {
            this.meter = meter;
            Title = "NeuralKarf";
            WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = Brushes.Transparent;
            ResizeMode = ResizeMode.NoResize; ShowInTaskbar = false; ShowActivated = false; Topmost = true; Focusable = false;
            Width = view.Width; Height = view.Height;
            Content = view;
            SourceInitialized += (s, e) =>
            {
                IntPtr h = new WindowInteropHelper(this).Handle; // click-through, never active, not in Alt+Tab
                Native.SetWindowLong(h, -20, Native.GetWindowLong(h, -20) | 0x20 | 0x80 | 0x08000000);
                HwndSource.FromHwnd(h).AddHook(Message);
            };
        }

        public void Say(string label, string hint, bool alarm)
        {
            view.Label = label; view.Hint = hint; view.Alarm = alarm;
            if (wanted) return;
            wanted = true;
            view.Refresh();
            Rect area = Place();
            Left = area.Left + (area.Width - Width) / 2;
            Top = area.Top - 6;
            meter.Start();
            last = TimeSpan.Zero;
            CompositionTarget.Rendering -= Frame;
            CompositionTarget.Rendering += Frame;
            Show();
            Topmost = false; Topmost = true; // above windows that became topmost since
        }

        // Read from Windows itself: WPF's own mouse events want a window that can become active.
        IntPtr Message(IntPtr h, int message, IntPtr w, IntPtr l, ref bool handled)
        {
            if (message == 0x202 && view.CrossHot) { handled = true; Dispatcher.BeginInvoke(Ended); } // the left button went up
            return IntPtr.Zero;
        }

        // The main screen; tests put the indicator on the other one.
        static Rect Place()
        {
            Rect main = SystemParameters.WorkArea;
            if (Environment.GetEnvironmentVariable("KARF_TEST_SCREEN") != "2") return main;
            foreach (var s in System.Windows.Forms.Screen.AllScreens)
                if (!s.Primary) return new Rect(s.WorkingArea.X, s.WorkingArea.Y, s.WorkingArea.Width, s.WorkingArea.Height);
            return main;
        }

        // Tests: KARF_TEST_CURSOR names a file with "x y" in place of the real cursor.
        static readonly string testCursor = Environment.GetEnvironmentVariable("KARF_TEST_CURSOR");
        static bool TestCursor(out CursorAt c)
        {
            c = new CursorAt();
            if (testCursor == null || !File.Exists(testCursor)) return false;
            string[] p = File.ReadAllText(testCursor).Split(' ');
            return p.Length == 2 && int.TryParse(p[0], out c.x) && int.TryParse(p[1], out c.y);
        }

        // Clicks go through the indicator, except while the cursor is on the cross.
        void Watch()
        {
            bool over = false;
            CursorAt c;
            if (view.Cross && (TestCursor(out c) || GetCursorPos(out c))) try { over = view.OverCross(view.PointFromScreen(new Point(c.x, c.y))); } catch (InvalidOperationException) { }
            if (over == view.CrossHot) return;
            view.CrossHot = over;
            IntPtr h = new WindowInteropHelper(this).Handle;
            int ex = Native.GetWindowLong(h, -20);
            Native.SetWindowLong(h, -20, over ? ex & ~0x20 : ex | 0x20);
        }

        public void Away() { wanted = false; LiveLabel = null; view.Cross = false; }

        void Frame(object s, EventArgs e)
        {
            TimeSpan t = ((RenderingEventArgs)e).RenderingTime;
            if (t - last < TimeSpan.FromMilliseconds(24)) return; // 40 frames a second are smooth enough on any screen
            double dt = last == TimeSpan.Zero ? 0.016 : Math.Min(0.1, (t - last).TotalSeconds);
            last = t;
            view.Reveal = Math.Max(0, Math.Min(1, view.Reveal + (wanted ? dt / 0.28 : -dt / 0.22)));
            view.Mic = HudView.Loudness(meter.Mic);
            view.Voice = HudView.Loudness(meter.Voice);
            if (LiveLabel != null) view.Label = LiveLabel();
            Watch();
            view.Advance(dt);
            if (wanted || view.Reveal > 0) return;
            CompositionTarget.Rendering -= Frame;
            meter.Stop();
            Hide();
        }

        // Tests: the indicator as a picture, without showing anything on the screen.
        public static void Picture(string file, string label, string hint, bool alarm, double mic, double voice, double reveal, bool cross = false, bool hot = false)
        {
            var v = new HudView { Label = label, Hint = hint, Alarm = alarm, Reveal = reveal, Cross = cross, CrossHot = hot };
            var r = new Random(3);
            for (int i = 0; i < 90; i++)
            {
                double beat = 0.45 + 0.55 * Math.Abs(Math.Sin(i * 0.21) * Math.Sin(i * 0.083 + 1)) * (0.8 + 0.2 * r.NextDouble());
                v.Mic = mic * beat; v.Voice = voice * beat; v.Advance(1 / 60.0);
            }
            v.Measure(new Size(v.Width, v.Height)); v.Arrange(new Rect(0, 0, v.Width, v.Height)); v.UpdateLayout();
            var bg = new DrawingVisual();
            using (var dc = bg.RenderOpen()) { dc.DrawRectangle(new SolidColorBrush(Color.FromRgb(0x2a, 0x2d, 0x38)), null, new Rect(0, 0, v.Width, v.Height)); dc.DrawRectangle(new VisualBrush(v), null, new Rect(0, 0, v.Width, v.Height)); }
            var b = new RenderTargetBitmap((int)(v.Width * 2), (int)(v.Height * 2), 192, 192, PixelFormats.Pbgra32);
            b.Render(bg);
            var p = new PngBitmapEncoder(); p.Frames.Add(BitmapFrame.Create(b));
            using (var f = File.Create(file)) p.Save(f);
        }
    }
}

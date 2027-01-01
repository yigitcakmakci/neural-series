// NeuralKarf KF-1: say "Karf" and Claude's voice mode opens, with the speech waves at the top of the main screen.
// Waits in the tray. Listening, comparing and measuring all happen on this computer; nothing is recorded or sent.
// --arka-plan (at sign-in) starts without a greeting.
// Tests: KARF_PROFILE (settings folder), KARF_TEST_WAV (a 16 kHz mono WAV instead of the microphone), KARF_TEST_EXE (the
// exe name that plays Claude; no link is opened), KARF_TEST_PICTURES (folder: draw the indicator's states there and end),
// KARF_TEST_LINK ("program|arguments" in place of claude://, {link} in it is the link), KARF_TEST_SESSIONS (folder of the sessions), KARF_TEST_SCREEN=2 (indicator on the second monitor),
// KARF_TEST_CLOSE (seconds of conversation after which the cross is pressed), KARF_TEST_THEME, KARF_INSTANCE (a name of its own, so that the user's running copy is left alone).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Speech.Recognition;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Threading;
using Microsoft.Win32;
using Forms = System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("NeuralKarf")]
[assembly: System.Reflection.AssemblyProduct("Neural Series")]
// its version is the series' version: build.ps1 writes it from package.json

namespace NeuralKarf
{
    class Settings
    {
        public static readonly string Folder = Environment.GetEnvironmentVariable("KARF_PROFILE") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "NeuralKarf");
        static string File_ { get { return Path.Combine(Folder, "ayarlar.ini"); } }
        public static string VoiceFile { get { return Path.Combine(Folder, "ses.txt"); } }

        public double Sensitivity = 0;                                     // added to the distance limit: -0.05, 0, +0.05
        public string Shortcut = "Alt+Shift+V";                            // Claude's own voice mode shortcut
        public string Link = "claude://claude.ai/new?surface=chat";        // opens Claude with a new chat
        public int PageMs = 1500, ColdStartMs = 4000;
        public bool Computer = true;                                       // call the Code session named "Karf" when there is one
        public string Session = "";                                        // that session's id, when it has another name

        public static Settings Load()
        {
            var s = new Settings();
            try
            {
                foreach (string l in File.ReadAllLines(File_))
                {
                    int at = l.IndexOf('=');
                    if (at < 0) continue;
                    string k = l.Substring(0, at).Trim(), v = l.Substring(at + 1).Trim();
                    double d; int n;
                    if (k == "duyarlilik" && double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out d)) s.Sensitivity = Math.Max(-0.1, Math.Min(0.1, d));
                    if (k == "kisayol" && v != "") s.Shortcut = v;
                    if (k == "baglanti" && v.StartsWith("claude://", StringComparison.Ordinal)) s.Link = v;
                    if (k == "bilgisayar") s.Computer = v != "0";
                    if (k == "oturum" && System.Text.RegularExpressions.Regex.IsMatch(v, "^local_[A-Za-z0-9-]{1,64}$")) s.Session = v;
                    if (k == "sayfa_ms" && int.TryParse(v, out n)) s.PageMs = Math.Max(0, Math.Min(20000, n));
                    if (k == "ilk_acilis_ms" && int.TryParse(v, out n)) s.ColdStartMs = Math.Max(0, Math.Min(60000, n));
                }
            }
            catch (IOException) { } // the first start
            return s;
        }
        public void Save()
        {
            Directory.CreateDirectory(Folder);
            File.WriteAllLines(File_, new[] { "duyarlilik=" + Sensitivity.ToString(CultureInfo.InvariantCulture), "kisayol=" + Shortcut, "baglanti=" + Link, "sayfa_ms=" + PageMs, "ilk_acilis_ms=" + ColdStartMs, "bilgisayar=" + (Computer ? "1" : "0"), "oturum=" + Session }, new UTF8Encoding(false));
        }
        public ushort[] VoiceKeys()
        {
            return Shortcut.Split('+').Select(k => k.Trim().ToUpperInvariant()).Select(k => (ushort)(k == "CTRL" ? 0x11 : k == "SHIFT" ? 0x10 : k == "ALT" ? 0x12 : k == "WIN" ? 0x5B : k.Length == 1 ? k[0] : 0)).Where(k => k != 0).ToArray();
        }
    }

    class App : Application
    {
        enum State { Waiting, Teaching, Opening, Live, Closing, Message }
        readonly Settings settings = Settings.Load();
        readonly Judge judge = new Judge { Voice = VoicePrint.Load(Settings.VoiceFile) };
        readonly Meter meter = new Meter();
        readonly Listener listener = new Listener();
        readonly VoicePrint lesson = new VoicePrint();
        readonly DispatcherTimer tick = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(100) };
        Hud hud;
        Forms.NotifyIcon tray;
        State state = State.Waiting;
        DateTime until, quietSince, lessonEnd;
        bool paused;
        readonly Stopwatch clock = Stopwatch.StartNew();
        List<float[][]> calls = new List<float[][]>(); // what was accepted, kept once the conversation shows that it was meant
        TimeSpan liveSince;

        static void Log(string s)
        {
            try
            {
                string f = Path.Combine(Settings.Folder, "karf.log");
                Directory.CreateDirectory(Settings.Folder);
                if (File.Exists(f) && new FileInfo(f).Length > 200000) File.Delete(f);
                File.AppendAllText(f, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff ") + s + "\r\n");
            }
            catch (Exception) { /* not critical */ }
        }

        void Begin(bool quiet)
        {
            ShutdownMode = ShutdownMode.OnExplicitShutdown;
            DispatcherUnhandledException += (s, e) => { Log("error: " + e.Exception); e.Handled = true; };
            Curtain.Note = Path.Combine(Settings.Folder, "perde.txt");
            Curtain.Rescue();
            hud = new Hud(meter) { Ended = Close };
            listener.Log = Log;
            listener.Heard += r => Dispatcher.BeginInvoke((Action)(() => Heard(r)));
            listener.Trouble += m => Dispatcher.BeginInvoke((Action)(() => { if (tray != null) tray.Text = "Karf: " + m; }));
            MakeTray();
            tick.Tick += (s, e) => Tick();
            tick.Start();
            listener.Start();
            Log("started, recordings: " + judge.Voice.Samples.Count + "+" + judge.Voice.Later.Count + ", session: " + (Call.Session(settings) == "" ? "none" : "found"));
            if (!judge.Voice.Ready) Teach();
            else if (!quiet) Message("KARF DİNLİYOR", "\"KARF\" DE", false, 3);
        }

        /* ---------- what was heard ---------- */
        void Heard(RecognitionResult r)
        {
            if (state == State.Teaching) { Learn(r); return; }
            if (paused || (state != State.Waiting && state != State.Message)) return;
            Candidate c = judge.Weigh(r);
            if (c == null || c.Distance >= 99) return;
            judge.Decide(c, settings.Sensitivity, clock.Elapsed.TotalSeconds);
            Log(c.ToString());
            if (!c.Accepted) return;
            calls = judge.Taken(c);
            Open();
        }

        void Open()
        {
            state = State.Opening;
            hud.Cross = false;
            hud.Say("SENİ DUYDUM", "BAĞLANIYOR", false);
            Task.Run(() => Claude.OpenVoice(meter, settings, Log)).ContinueWith(t => Dispatcher.BeginInvoke((Action)(() =>
            {
                string wrong = t.IsFaulted ? "BİR ŞEY TERS GİTTİ" : t.Result;
                if (t.IsFaulted) Log("open: " + t.Exception);
                if (wrong != null) { Log("not opened: " + wrong); Message(wrong, "CLAUDE'U AÇIP BAK", true, 6); return; }
                Log("voice mode on");
                listener.Pause(); // Claude has the conversation now
                state = State.Live;
                quietSince = DateTime.MaxValue;
                liveSince = clock.Elapsed;
                hud.Say("DİNLİYOR", Call.On ? "BİLGİSAYARINDA" : "SOHBET", false);
                hud.Cross = true;
                double end;
                if (double.TryParse(Environment.GetEnvironmentVariable("KARF_TEST_CLOSE"), NumberStyles.Float, CultureInfo.InvariantCulture, out end))
                    Task.Delay((int)(end * 1000)).ContinueWith(x => Dispatcher.BeginInvoke((Action)Close));
                DateTime spoke = DateTime.MinValue;
                hud.LiveLabel = () => { if (meter.Voice > 0.01) spoke = DateTime.UtcNow; return (DateTime.UtcNow - spoke).TotalSeconds < 0.7 ? "KARF KONUŞUYOR" : "DİNLİYOR"; };
            })));
        }

        // The cross on the indicator, or the tray menu.
        void Close()
        {
            if (state != State.Live) return;
            state = State.Closing;
            hud.LiveLabel = null; hud.Cross = false;
            hud.Say("BİTİYOR", "KONUŞMA MODU", false);
            Task.Run(() => Claude.CloseVoice(meter, settings, Log)).ContinueWith(t => Dispatcher.BeginInvoke((Action)(() =>
            {
                string wrong = t.IsFaulted ? "BİR ŞEY TERS GİTTİ" : t.Result;
                if (t.IsFaulted) Log("close: " + t.Exception);
                if (wrong == null) { Log("voice mode closed"); Learned(); Rest(); return; }
                // still talking: keep showing it
                Log("not closed: " + wrong);
                state = State.Live; quietSince = DateTime.MaxValue;
                hud.Say(wrong, "CLAUDE'DAN KAPAT", true); hud.Cross = true;
            })));
        }

        void Tick()
        {
            DateTime now = DateTime.UtcNow;
            if (state == State.Live)
            {
                // over when Claude has let go of the microphone for a moment
                if (meter.Listening) quietSince = DateTime.MaxValue;
                else if (quietSince == DateTime.MaxValue) quietSince = now;
                else if ((now - quietSince).TotalSeconds > 1.5) { Log("voice mode off"); Learned(); Rest(); }
            }
            else if (state == State.Message && now > until) Rest();
            else if (state == State.Teaching && now > lessonEnd) { Log("lesson given up"); Message("SESİNİ TANIMIYORUM", "TEPSİ: SESİMİ TANIT", true, 6); }
        }

        // A conversation of some length: the calls that led to it were right.
        void Learned()
        {
            if (calls.Count > 0 && (clock.Elapsed - liveSince).TotalSeconds > 10)
            {
                foreach (var f in calls) judge.Voice.Add(f);
                try { judge.Voice.Save(Settings.VoiceFile); } catch (IOException) { }
                Log("learned from " + calls.Count + " call(s), recordings: " + judge.Voice.Samples.Count + "+" + judge.Voice.Later.Count);
            }
            calls.Clear();
        }

        void Rest()
        {
            state = State.Waiting;
            hud.Away();
            if (!paused) listener.Start();
        }

        void Message(string label, string hint, bool alarm, double seconds)
        {
            state = State.Message;
            hud.LiveLabel = null;
            hud.Say(label, hint, alarm);
            until = DateTime.UtcNow.AddSeconds(seconds);
        }

        /* ---------- learning the user's voice ---------- */
        void Teach()
        {
            if (state == State.Opening || state == State.Live || state == State.Closing) return;
            paused = false;
            lesson.Samples.Clear();
            state = State.Teaching;
            lessonEnd = DateTime.UtcNow.AddSeconds(90);
            listener.Start();
            hud.LiveLabel = null;
            hud.Say("\"KARF\" DE", "SES TANITMA 1/" + VoicePrint.Wanted, false);
        }

        void Learn(RecognitionResult r)
        {
            var open = new Judge { Voice = lesson };
            Candidate c = open.Weigh(r);
            if (c == null) return;
            bool likely = c.Karf >= Judge.MinKarf && c.Karf - c.Other >= Judge.Margin && c.Features != null;
            Log("lesson: karf=" + c.Karf.ToString("0.00", CultureInfo.InvariantCulture) + " other=" + c.Other.ToString("0.00", CultureInfo.InvariantCulture) + (likely ? " taken" : " again"));
            if (!likely) { hud.Say("TEKRAR: \"KARF\"", "SES TANITMA " + (lesson.Samples.Count + 1) + "/" + VoicePrint.Wanted, false); return; }
            lesson.Samples.Add(c.Features);
            if (lesson.Samples.Count >= VoicePrint.Wanted) lesson.DropOdd();
            lessonEnd = DateTime.UtcNow.AddSeconds(60);
            if (lesson.Samples.Count < VoicePrint.Wanted)
            {
                hud.Say("GÜZEL, TEKRAR DE", "SES TANITMA " + (lesson.Samples.Count + 1) + "/" + VoicePrint.Wanted, false);
                return;
            }
            judge.Voice = new VoicePrint();
            judge.Voice.Samples.AddRange(lesson.Samples);
            judge.Voice.Save(Settings.VoiceFile);
            Log("lesson learned, limit " + judge.Voice.Limit(Judge.Factor).ToString("0.000", CultureInfo.InvariantCulture));
            Message("SESİNİ TANIDIM", "ARTIK \"KARF\" DE", false, 4);
        }

        /* ---------- the tray ---------- */
        const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
        static bool StartsWithWindows
        {
            get { using (RegistryKey k = Registry.CurrentUser.OpenSubKey(RunKey)) return k != null && k.GetValue("NeuralKarf") != null; }
            set
            {
                using (RegistryKey k = Registry.CurrentUser.CreateSubKey(RunKey))
                    if (value) k.SetValue("NeuralKarf", "\"" + Forms.Application.ExecutablePath + "\" --arka-plan"); else k.DeleteValue("NeuralKarf", false);
            }
        }

        void MakeTray()
        {
            var menu = new Forms.ContextMenuStrip();
            var title = new Forms.ToolStripMenuItem("NeuralKarf KF-1") { Enabled = false };
            var listen = new Forms.ToolStripMenuItem("Dinle", null, (s, e) => { paused = !paused; if (paused) { listener.Pause(); if (state == State.Teaching) Rest(); } else if (state != State.Live && state != State.Closing) listener.Start(); });
            var end = new Forms.ToolStripMenuItem("Konuşmayı bitir", null, (s, e) => Close());
            var teach = new Forms.ToolStripMenuItem("Sesimi tanıt…", null, (s, e) => Teach());
            var sense = new Forms.ToolStripMenuItem("Duyarlılık");
            foreach (var p in new[] { new KeyValuePair<string, double>("Sıkı (yanlış açılıyorsa)", -0.05), new KeyValuePair<string, double>("Normal", 0), new KeyValuePair<string, double>("Gevşek (duymuyorsa)", 0.05) })
            {
                double v = p.Value;
                sense.DropDownItems.Add(new Forms.ToolStripMenuItem(p.Key, null, (s, e) => { settings.Sensitivity = v; settings.Save(); }) { Tag = v });
            }
            var computer = new Forms.ToolStripMenuItem("Bilgisayarıma erişsin", null, (s, e) =>
            {
                settings.Computer = !settings.Computer || Call.Session(settings) == "";
                settings.Save();
                if (settings.Computer && Call.Session(settings) == "" && state == State.Waiting) Message("KARF OTURUMU YOK", "CODE'DA \"KARF\" AÇ", true, 6);
            });
            var auto = new Forms.ToolStripMenuItem("Windows ile başlat", null, (s, e) => { try { StartsWithWindows = !StartsWithWindows; } catch (Exception x) { Log("autostart: " + x.Message); } });
            var quit = new Forms.ToolStripMenuItem("Çıkış", null, (s, e) => { tray.Visible = false; listener.Pause(); Shutdown(); });
            menu.Items.AddRange(new Forms.ToolStripItem[] { title, new Forms.ToolStripSeparator(), end, listen, teach, sense, computer, auto, new Forms.ToolStripSeparator(), quit });
            menu.Opening += (s, e) =>
            {
                listen.Checked = !paused; end.Enabled = state == State.Live; auto.Checked = StartsWithWindows; computer.Checked = Call.Session(settings) != "";
                foreach (Forms.ToolStripMenuItem i in sense.DropDownItems) i.Checked = Math.Abs((double)i.Tag - settings.Sensitivity) < 0.001;
            };
            tray = new Forms.NotifyIcon { Icon = Icon.ExtractAssociatedIcon(Forms.Application.ExecutablePath), Text = "Karf dinliyor", ContextMenuStrip = menu, Visible = true };
        }

        [STAThread]
        static void Main(string[] args)
        {
            string pictures = Environment.GetEnvironmentVariable("KARF_TEST_PICTURES");
            if (pictures != null)
            {
                Hud.Picture(Path.Combine(pictures, "1-acilis.png"), "SENİ DUYDUM", "BAĞLANIYOR", false, 0.25, 0, 1);
                Hud.Picture(Path.Combine(pictures, "2-dinliyor.png"), "DİNLİYOR", "SOHBET", false, 0.9, 0, 1, true);
                Hud.Picture(Path.Combine(pictures, "3-konusuyor.png"), "KARF KONUŞUYOR", "BİLGİSAYARINDA", false, 0, 0.9, 1, true);
                Hud.Picture(Path.Combine(pictures, "4-sessiz.png"), "DİNLİYOR", "SOHBET", false, 0, 0, 1);
                Hud.Picture(Path.Combine(pictures, "5-tanit.png"), "GÜZEL, TEKRAR DE", "SES TANITMA 3/5", false, 0.6, 0, 1);
                Hud.Picture(Path.Combine(pictures, "6-hata.png"), "KONUŞMA MODU AÇILMADI", "CLAUDE'U AÇIP BAK", true, 0.1, 0, 1);
                return;
            }
            string name = "NeuralKarf.KF1" + Environment.GetEnvironmentVariable("KARF_INSTANCE");
            bool first;
            using (new Mutex(true, name, out first))
            using (var again = new EventWaitHandle(false, EventResetMode.AutoReset, name + ".again"))
            {
                if (!first) { again.Set(); return; }
                var app = new App();
                app.Startup += (s, e) => app.Begin(args.Contains("--arka-plan"));
                ThreadPool.RegisterWaitForSingleObject(again, (o, t) => app.Dispatcher.BeginInvoke((Action)(() => { if (app.state == State.Waiting) app.Message(app.paused ? "KARF DURAKLADI" : "KARF DİNLİYOR", app.paused ? "TEPSİ: DİNLE" : "\"KARF\" DE", false, 3); })), null, -1, false);
                app.Run();
                if (app.tray != null) app.tray.Dispose();
            }
        }
    }
}

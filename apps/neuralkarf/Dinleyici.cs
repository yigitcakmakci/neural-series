// Waits for "Karf". Two judges, both on this computer: Windows' own speech recognizer with a tiny grammar (the ways
// "Karf" can sound, against ordinary Turkish words that come close: kahve, harf, zarf, kafa...), then the user's own
// recordings (Ses.cs). The sound is never stored and never leaves the computer.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Speech.AudioFormat;
using System.Speech.Recognition;
using System.Speech.Recognition.SrgsGrammar;

namespace NeuralKarf
{
    class Candidate
    {
        public double Karf, Other, Distance = 99, Limit;
        public string OtherWord = "";
        public float[][] Features;
        public bool Accepted, Again;
        public override string ToString()
        {
            return string.Format(CultureInfo.InvariantCulture, "{0} karf={1:0.00} other={2:0.00}({3}) distance={4:0.000} limit={5:0.000}",
                Accepted ? Again ? "ACCEPT (called again)" : "ACCEPT" : "reject", Karf, Other, OtherWord, Distance, Limit);
        }
    }

    class Judge
    {
        // The recognizer only proposes; the user's recordings decide.
        public static double MinKarf = 0.25, Margin = -0.25, Factor = 1.35;
        public VoicePrint Voice = new VoicePrint();

        // Somebody who is not heard calls again: two near misses in a short time count as a call.
        public static double NearMiss = 0.10, AgainSeconds = 10;
        readonly List<KeyValuePair<double, Candidate>> near = new List<KeyValuePair<double, Candidate>>();

        public Candidate Decide(Candidate c, double sensitivity, double seconds)
        {
            c.Limit += sensitivity;
            c.Accepted = c.Distance <= c.Limit;
            near.RemoveAll(n => seconds - n.Key > AgainSeconds);
            if (!c.Accepted && c.Distance <= c.Limit + NearMiss && c.Karf >= 0.6)
            {
                c.Again = c.Accepted = near.Count > 0;
                near.Add(new KeyValuePair<double, Candidate>(seconds, c));
            }
            return c;
        }
        // The calls that led here, for learning; asked once the conversation has shown that they were meant.
        public List<float[][]> Taken(Candidate c)
        {
            var l = near.Select(n => n.Value.Features).Where(f => f != c.Features).ToList();
            l.Add(c.Features);
            near.Clear();
            return l;
        }

        public Candidate Weigh(RecognitionResult r)
        {
            if (r == null) return null;
            var c = new Candidate();
            foreach (RecognizedPhrase p in r.Alternates)
            {
                string tag = p.Semantics.Value as string ?? "";
                if (tag == "KARF") c.Karf = Math.Max(c.Karf, p.Confidence);
                else if (p.Confidence > c.Other) { c.Other = p.Confidence; c.OtherWord = tag; }
            }
            if (c.Karf <= 0) return c;
            if (c.Karf < MinKarf || c.Karf - c.Other < Margin) return c;
            c.Features = Mfcc.Features(WordSound(r));
            c.Distance = Voice.Score(c.Features);
            c.Limit = Voice.Limit(Factor);
            c.Accepted = c.Distance <= c.Limit;
            return c;
        }

        // The sound of the word itself, without the rest of the sentence.
        public static float[] WordSound(RecognitionResult r)
        {
            RecognizedAudio a = null;
            RecognizedWordUnit w = r.Words.FirstOrDefault(x => x.Text.StartsWith("w", StringComparison.Ordinal));
            try { if (w != null) a = r.GetAudioForWordRange(w, w); } catch (Exception) { a = null; }
            if (a == null) a = r.Audio;
            if (a == null) return new float[0];
            using (var m = new MemoryStream())
            {
                a.WriteToAudioStream(m);
                if (a.Format.BitsPerSample != 16 || a.Format.ChannelCount != 1) return new float[0];
                return Mfcc.Resample(Mfcc.FromPcm16(m.ToArray()), a.Format.SamplesPerSecond);
            }
        }
    }

    static class Recognizer
    {
        static readonly string[] karf = { "K AA R F", "K AA F", "K AH R F", "K AX R F", "K AH F", "K AA H F", "G AA F", "G AA R F", "K O F", "K AO F", "K AA R V" };
        static readonly string[] others = {
            "harf:H AA R F", "harf:H AH R F", "zarf:Z AA R F", "sarf:S AA R F", "saf:S AA F", "laf:L AA F", "tuhaf:T UH H AA F",
            "kar:K AA R", "kar:K AA", "kar:K AH R", "kart:K AA R T", "kart:K AA T", "kart:K AH R T", "kalk:K AA L K", "kalk:K AH L K",
            "kalp:K AA L P", "kalp:K AH L P", "kap:K AA P", "kap:K AH P", "kaç:K AA CH", "kaç:K AH CH", "kaş:K AA SH", "kas:K AH S", "kas:K AA S",
            "kafa:K AA F AA", "kafa:K AH F AH", "kafe:K AA F EH", "karşı:K AA R SH IH", "karşı:K AA SH IH", "karar:K AA R AA R",
            "kargo:K AA R G O", "karga:K AA R G AA", "karı:K AA R AX", "karlı:K AA R L IH", "karnım:K AA R N AX M", "kalıp:K AA L AX P",
            "kahve:K AA H V EH", "kahve:K AA V EH", "kahve:K AH V EH", "kahve:G AA V EH", "kahve:K AA H V", "kırk:K AX R K", "kurt:K UH R T", "kurt:K ER T",
            "taraf:T AA R AA F", "taraf:T AH R AH F", "taraf:AA R AA F", "fark:F AA R K", "fark:F AA K", "park:P AA R K", "park:P AA K",
            "çarp:CH AA R P", "çarp:CH AA P", "şarj:SH AA R ZH", "şarj:SH AA ZH", "tarz:T AA R Z", "tarz:T AA Z", "kaptan:K AA P T AA N",
            "kampa:K AA M P AA", "kamp:K AA M P", "kapat:K AA P AA T", "arka:AA R K AA", "kadar:K AA D AA R", "kal:K AA L", "kan:K AA N",
            "kat:K AA T", "kay:K AA J", "başka:B AA SH K AA", "kalkma:K AA L K M AA", "kalktı:K AA L K T AX", "kaldı:K AA L D AX",
            "kork:K O R K", "korku:K O R K UH", "kol:K O L", "kop:K O P", "kov:K O V", "koş:K O SH", "çok:CH O K", "yok:J O K", "top:T O P" };

        // The installed English recognizer hears phones, not words, so a Turkish word is no problem for it.
        public static RecognizerInfo Find()
        {
            var all = SpeechRecognitionEngine.InstalledRecognizers();
            return all.FirstOrDefault(r => r.Culture.Name == "en-GB") ?? all.FirstOrDefault(r => r.Culture.TwoLetterISOLanguageName == "en");
        }

        public static SpeechRecognitionEngine Create()
        {
            RecognizerInfo info = Find();
            if (info == null) return null;
            var d = new SrgsDocument { Culture = info.Culture, PhoneticAlphabet = SrgsPhoneticAlphabet.Ups };
            var words = new SrgsOneOf();
            int n = 0;
            foreach (string p in karf.Select(k => "KARF:" + k).Concat(others))
            {
                int at = p.IndexOf(':');
                var token = new SrgsToken("w" + n++) { Pronunciation = p.Substring(at + 1) };
                var item = new SrgsItem(token);
                item.Add(new SrgsSemanticInterpretationTag("out=\"" + p.Substring(0, at) + "\";"));
                words.Add(item);
            }
            var rule = new SrgsRule("karf") { Scope = SrgsRuleScope.Public };
            var before = new SrgsItem(0, 1); before.Add(SrgsRuleRef.Garbage);
            var after = new SrgsItem(0, 1); after.Add(SrgsRuleRef.Garbage);
            rule.Add(before); rule.Add(words); rule.Add(after);
            d.Rules.Add(rule);
            d.Root = rule;
            var e = new SpeechRecognitionEngine(info);
            e.LoadGrammar(new Grammar(d));
            e.MaxAlternates = 20;
            e.InitialSilenceTimeout = TimeSpan.Zero;
            e.BabbleTimeout = TimeSpan.Zero;
            e.EndSilenceTimeout = TimeSpan.FromMilliseconds(250);
            e.EndSilenceTimeoutAmbiguous = TimeSpan.FromMilliseconds(350);
            // the recognizer must not drift with what it hears over the day
            try { e.UpdateRecognizerSetting("AdaptationOn", 0); } catch (Exception) { /* an older recognizer */ }
            try { e.UpdateRecognizerSetting("PersistedBackgroundAdaptation", 0); } catch (Exception) { }
            return e;
        }
    }

    // Keeps the recognizer on the default microphone: starts again when the microphone changes, goes away or comes back.
    class Listener
    {
        public event Action<RecognitionResult> Heard = delegate { };
        public event Action<string> Trouble = delegate { };
        public Action<string> Log = delegate { };
        readonly object gate = new object();
        readonly string wav = Environment.GetEnvironmentVariable("KARF_TEST_WAV");
        readonly System.Threading.Timer watch;
        SpeechRecognitionEngine engine;
        Sound sound;
        bool wanted;
        string device = "", said = "";

        public Listener() { watch = new System.Threading.Timer(o => Check(), null, 2000, 2000); }

        public void Start() { lock (gate) { wanted = true; if (engine == null) Open(); } }
        public void Pause() { lock (gate) { wanted = false; Close(); } }

        void Tell(string m) { if (m == said) return; said = m; Log("microphone: " + m); Trouble(m); }

        void Open()
        {
            SpeechRecognitionEngine e = null;
            Sound from = null;
            try
            {
                e = Recognizer.Create();
                if (e == null) { Tell("İngilizce konuşma tanıma paketi yok"); return; }
                device = Meter.DefaultMicrophone();
                from = wav != null ? (Sound)new PacedWav(wav) : new Microphone();
                e.SetInputToAudioStream(from, new SpeechAudioFormatInfo(Mfcc.Rate, AudioBitsPerSample.Sixteen, AudioChannel.Mono));
                SpeechRecognitionEngine mine = e;
                e.SpeechRecognized += (s, a) => Heard(a.Result);
                e.SpeechRecognitionRejected += (s, a) => Heard(a.Result);
                e.RecognizeCompleted += (s, a) => System.Threading.ThreadPool.QueueUserWorkItem(o => { lock (gate) if (engine == mine) { Log("recognizer stopped" + (a.Error != null ? ": " + a.Error.Message : "")); Close(); } });
                e.RecognizeAsync(RecognizeMode.Multiple);
                engine = e;
                sound = from;
                Tell("dinliyor");
            }
            catch (Exception x)
            {
                if (from != null) from.End();
                if (e != null) try { e.Dispose(); } catch (Exception) { }
                Tell("mikrofon açılamadı");
                Log(x.GetType().Name + ": " + x.Message);
            }
        }

        void Close()
        {
            SpeechRecognitionEngine e = engine;
            engine = null;
            if (sound != null) sound.End();
            sound = null;
            if (e == null) return;
            // ending a recognizer may wait for its own events: never while holding the gate
            System.Threading.ThreadPool.QueueUserWorkItem(o => { try { e.RecognizeAsyncCancel(); e.Dispose(); } catch (Exception) { } });
        }

        void Check()
        {
            if (!System.Threading.Monitor.TryEnter(gate)) return;
            try
            {
                if (!wanted) return;
                if (engine != null && wav == null && Meter.DefaultMicrophone() != device) { Log("another default microphone"); Close(); }
                if (engine == null) Open();
            }
            finally { System.Threading.Monitor.Exit(gate); }
        }
    }
}

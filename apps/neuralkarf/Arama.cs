// The conversation that reaches this computer. Voice mode in a chat cannot: it has no files, no programs. The voice call
// of a Claude Code session can, because that session works on this computer, inside its folder and with the permissions
// the user gave it. So when there is a session named "Karf" in the Code tab, "Karf" calls that one.
// It has no shortcut, only a button. The button is pressed through Windows' accessibility interface, which needs neither
// the keyboard nor the front, and only when Claude's page shows that very session.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;

namespace NeuralKarf
{
    static class Call
    {
        static readonly string[] talk = { "Claude ile konuş", "Talk to Claude", "Mit Claude sprechen", "Parler à Claude", "Hablar con Claude", "Parla con Claude", "Falar com o Claude", "Claude と話す", "Claude와 대화하기", "Claude से बात करें", "Bicara dengan Claude" };
        static readonly Regex end = new Regex(@"^(End call|End voice mode)$|(arama|görüşme|çağrı|konuşma|sesli mod).{0,14}(bitir|sonlandır|kapat)", RegexOptions.IgnoreCase);
        static HashSet<string> before = new HashSet<string>(); // the buttons there were before the call
        public static bool On;                                 // the conversation of now is a call

        // The session named "Karf" that was used last; "" when there is none.
        public static string Session(Settings settings)
        {
            if (!settings.Computer) return "";
            if (settings.Session != "") return settings.Session;
            string local = Environment.GetEnvironmentVariable("KARF_TEST_SESSIONS") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Claude-Data");
            try
            {
                if (!Directory.Exists(local)) return "";
                foreach (FileInfo f in new DirectoryInfo(local).GetDirectories().Select(d => new DirectoryInfo(Path.Combine(d.FullName, "claude-code-sessions"))).Where(d => d.Exists)
                    .SelectMany(d => d.GetDirectories()).SelectMany(d => d.GetDirectories()).SelectMany(d => d.GetFiles("local_*.json")).OrderByDescending(f => f.LastWriteTimeUtc))
                {
                    string s = File.ReadAllText(f.FullName);
                    if (!Regex.IsMatch(s, "\"title\"\\s*:\\s*\"karf\"", RegexOptions.IgnoreCase)) continue;
                    // the session's own title: one that only speaks of "Karf" somewhere inside is another session
                    var d = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 1000 }.DeserializeObject(s) as Dictionary<string, object>;
                    object title, old;
                    if (d == null || !d.TryGetValue("title", out title) || !"karf".Equals((title as string ?? "").Trim(), StringComparison.OrdinalIgnoreCase)) continue;
                    if (d.TryGetValue("isArchived", out old) && true.Equals(old)) continue;
                    return Path.GetFileNameWithoutExtension(f.Name);
                }
            }
            catch (Exception) { } // being written just now, or not readable: a chat then
            return "";
        }

        static List<AutomationElement> Find(AutomationElement root, ControlType type)
        {
            return root.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, type)).Cast<AutomationElement>().ToList();
        }

        // The pages of Claude that show this session, as their accessibility trees.
        static List<AutomationElement> Pages(string session)
        {
            var l = new List<AutomationElement>();
            foreach (IntPtr h in Claude.Windows().Where(Native.IsWindowVisible))
                try
                {
                    foreach (AutomationElement d in Find(AutomationElement.FromHandle(h), ControlType.Document))
                    {
                        object v;
                        if (d.TryGetCurrentPattern(ValuePattern.Pattern, out v) && (((ValuePattern)v).Current.Value ?? "").Split('?', '#')[0].EndsWith("/" + session, StringComparison.Ordinal)) l.Add(d);
                    }
                }
                catch (Exception) { } // the window is changing: looked at again in a moment
            return l;
        }

        static string Name(AutomationElement e) { try { return e.Current.Name ?? ""; } catch (Exception) { return ""; } }

        static bool Press(string session, Func<string, bool> which, out List<string> names)
        {
            names = new List<string>();
            foreach (AutomationElement page in Pages(session))
                try
                {
                    List<AutomationElement> all = Find(page, ControlType.Button);
                    names.AddRange(all.Select(Name));
                    AutomationElement b = all.FirstOrDefault(x => which(Name(x)) && x.Current.IsEnabled);
                    object p;
                    if (b == null || !b.TryGetCurrentPattern(InvokePattern.Pattern, out p)) continue;
                    ((InvokePattern)p).Invoke();
                    return true;
                }
                catch (Exception) { }
            return false;
        }

        // Null when the call is on, otherwise what went wrong. The page of the session is on its way already.
        public static string Start(string session, Curtain curtain, Meter meter, Action<string> log)
        {
            var w = Stopwatch.StartNew();
            bool given = false;
            List<string> names = null;
            while (w.ElapsedMilliseconds < 15000)
            {
                if (!given && Claude.InFront()) { curtain.GiveBack(); given = true; log("front back after " + w.ElapsedMilliseconds + " ms"); }
                if (Press(session, n => talk.Contains(n), out names))
                {
                    before = new HashSet<string>(names);
                    log("call button pressed after " + w.ElapsedMilliseconds + " ms");
                    for (var on = Stopwatch.StartNew(); on.ElapsedMilliseconds < 10000; Thread.Sleep(50))
                        if (meter.ClaudeListens()) { On = true; Thread.Sleep(1200); return null; }
                    return "ARAMA BAŞLAMADI";
                }
                Thread.Sleep(150);
            }
            log(names == null || names.Count == 0 ? "the session's page did not show" : "no call button among " + names.Count + " buttons");
            return names == null || names.Count == 0 ? "KARF OTURUMU AÇILMADI" : "ARAMA DÜĞMESİ YOK";
        }

        public static bool End(string session, Action<string> log)
        {
            List<string> names;
            if (Press(session, n => end.IsMatch(n) && !before.Contains(n), out names)) { log("end button pressed"); return true; }
            // so that a button with another name can be found in the log
            log("no end button; new buttons: " + string.Join(" | ", names.Where(n => n != "" && n.Length < 50 && !before.Contains(n)).Distinct().Take(12)));
            return false;
        }
    }
}

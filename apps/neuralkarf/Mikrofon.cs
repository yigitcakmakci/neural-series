// The default microphone as a stream for the recognizer: taken straight from Windows, cleaned and raised (Yukselt.cs).
// Nothing is stored: at most the last seconds wait in memory until the recognizer has read them.
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace NeuralKarf
{
    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    struct WaveFormat { public ushort tag, channels; public uint rate, bytesPerSecond; public ushort blockAlign, bits, extra; }
    [ComImport, Guid("1CB9AD4C-DBFA-4C32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioClient
    {
        [PreserveSig] int Initialize(int mode, uint flags, long buffer, long period, ref WaveFormat f, IntPtr session);
        [PreserveSig] int GetBufferSize(out uint frames);
        [PreserveSig] int GetStreamLatency(out long t);
        [PreserveSig] int GetCurrentPadding(out uint frames);
        [PreserveSig] int IsFormatSupported(int mode, ref WaveFormat f, out IntPtr closest);
        [PreserveSig] int GetMixFormat(out IntPtr f);
        [PreserveSig] int GetDevicePeriod(out long normal, out long least);
        [PreserveSig] int Start();
        [PreserveSig] int Stop();
        [PreserveSig] int Reset();
        [PreserveSig] int SetEventHandle(IntPtr h);
        [PreserveSig] int GetService(ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object o);
    }
    [ComImport, Guid("C8ADBD64-E71E-48A0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioCaptureClient
    {
        [PreserveSig] int GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong at, out ulong time);
        [PreserveSig] int ReleaseBuffer(uint frames);
        [PreserveSig] int GetNextPacketSize(out uint frames);
    }

    // 16 kHz, 16 bit, mono.
    abstract class Sound : Stream
    {
        readonly Queue<byte[]> ready = new Queue<byte[]>();
        readonly Raiser raiser = new Raiser();
        byte[] part;
        int from;
        long at;
        protected volatile bool Over;

        protected void Put(float[] s, int count)
        {
            var b = new byte[count * 2];
            int n = 0;
            raiser.Process(s, count, v =>
            {
                short q = (short)Math.Max(-32768, Math.Min(32767, v * 32768));
                if (n + 1 < b.Length) { b[n++] = (byte)q; b[n++] = (byte)(q >> 8); } else rest.Add(q);
            });
            lock (ready)
            {
                if (rest.Count > 0) { var all = new byte[n + rest.Count * 2]; Array.Copy(b, all, n); foreach (short q in rest) { all[n++] = (byte)q; all[n++] = (byte)(q >> 8); } b = all; rest.Clear(); }
                if (n < b.Length) Array.Resize(ref b, n);
                if (n > 0) ready.Enqueue(b);
                while (ready.Count > 1000) ready.Dequeue(); // nobody reads: keep the last seconds only
                Monitor.PulseAll(ready);
            }
        }
        readonly List<short> rest = new List<short>(); // the raiser works in steps, so now and then it gives more than it took

        public void End() { Over = true; lock (ready) Monitor.PulseAll(ready); }

        // Gives exactly what was asked for: the recognizer takes anything less for the end of the sound.
        public override int Read(byte[] b, int offset, int count)
        {
            int done = 0;
            lock (ready)
            {
                while (done < count)
                {
                    if (part == null)
                    {
                        if (ready.Count > 0) { part = ready.Dequeue(); from = 0; }
                        else if (Over) break;
                        else { Monitor.Wait(ready, 500); continue; }
                    }
                    int n = Math.Min(count - done, part.Length - from);
                    Array.Copy(part, from, b, offset + done, n);
                    from += n; at += n; done += n;
                    if (from >= part.Length) part = null;
                }
            }
            return done;
        }
        public override bool CanRead { get { return true; } }
        public override bool CanSeek { get { return false; } }
        public override bool CanWrite { get { return false; } }
        public override long Length { get { return long.MaxValue; } }
        public override long Position { get { return at; } set { } }
        public override void Flush() { }
        public override long Seek(long o, SeekOrigin s) { return at; }
        public override void SetLength(long v) { }
        public override void Write(byte[] b, int o, int c) { }
    }

    class Microphone : Sound
    {
        readonly ManualResetEvent opened = new ManualResetEvent(false);
        string wrong;

        // Throws when there is no microphone or Windows does not allow it.
        public Microphone()
        {
            var t = new Thread(Run) { IsBackground = true, Name = "microphone", Priority = ThreadPriority.AboveNormal };
            t.SetApartmentState(ApartmentState.MTA);
            t.Start();
            if (!opened.WaitOne(5000)) { End(); throw new IOException("the microphone does not answer"); }
            if (wrong != null) throw new IOException(wrong);
        }

        static void Check(int hr, string what) { if (hr < 0) throw new IOException(what + " 0x" + hr.ToString("X8")); }

        void Run()
        {
            IAudioClient client = null;
            try
            {
                var all = (IMMDeviceEnumerator)new DeviceEnumerator();
                IMMDevice d; object o;
                Check(all.GetDefaultAudioEndpoint(1, 0, out d), "no microphone");
                Guid g = typeof(IAudioClient).GUID;
                Check(d.Activate(ref g, 23, IntPtr.Zero, out o), "microphone");
                client = (IAudioClient)o;
                var f = new WaveFormat { tag = 1, channels = 1, rate = Mfcc.Rate, bits = 16, blockAlign = 2, bytesPerSecond = Mfcc.Rate * 2 };
                Check(client.Initialize(0, 0x88000000, 5000000, 0, ref f, IntPtr.Zero), "microphone format"); // Windows converts to our format
                g = typeof(IAudioCaptureClient).GUID;
                Check(client.GetService(ref g, out o), "microphone service");
                var capture = (IAudioCaptureClient)o;
                Check(client.Start(), "microphone start");
                opened.Set();
                var raw = new byte[0]; var s = new float[0];
                while (!Over)
                {
                    Thread.Sleep(20);
                    uint frames;
                    Check(capture.GetNextPacketSize(out frames), "microphone lost");
                    while (frames > 0 && !Over)
                    {
                        IntPtr data; uint flags; ulong x, y;
                        Check(capture.GetBuffer(out data, out frames, out flags, out x, out y), "microphone read");
                        int n = (int)frames;
                        if (s.Length < n) { s = new float[n]; raw = new byte[n * 2]; }
                        if ((flags & 2) != 0) Array.Clear(s, 0, n); // silence
                        else { Marshal.Copy(data, raw, 0, n * 2); for (int i = 0; i < n; i++) s[i] = BitConverter.ToInt16(raw, i * 2) / 32768f; }
                        Check(capture.ReleaseBuffer(frames), "microphone release");
                        Put(s, n);
                        Check(capture.GetNextPacketSize(out frames), "microphone lost");
                    }
                }
            }
            catch (Exception e) { wrong = e.Message; }
            finally
            {
                if (client != null) try { client.Stop(); Marshal.FinalReleaseComObject(client); } catch (Exception) { }
                End();
                opened.Set();
            }
        }
    }

    // Tests: a WAV file at the pace of a microphone, then a quiet room.
    class PacedWav : Sound
    {
        static readonly System.Diagnostics.Stopwatch clock = System.Diagnostics.Stopwatch.StartNew(); // time goes on between two listeners
        public PacedWav(string file)
        {
            float[] all = Mfcc.FromPcm16(new ArraySegment<byte>(File.ReadAllBytes(file)).ToTail(44));
            long at = clock.ElapsedMilliseconds * 16;
            new Thread(() =>
            {
                var s = new float[320]; var rnd = new Random(1);
                while (!Over)
                {
                    while (!Over && at + s.Length > clock.ElapsedMilliseconds * 16) Thread.Sleep(5);
                    for (int i = 0; i < s.Length; i++) s[i] = (at + i < all.Length ? all[at + i] : 0) + (float)(rnd.NextDouble() - 0.5) * 0.0004f;
                    at += s.Length;
                    Put(s, s.Length);
                }
            }) { IsBackground = true }.Start();
        }
    }
    static class Bytes { public static byte[] ToTail(this ArraySegment<byte> a, int skip) { var b = new byte[a.Count - skip]; Array.Copy(a.Array, a.Offset + skip, b, 0, b.Length); return b; } }
}

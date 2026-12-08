using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Windows.Forms;

namespace RizeWorldDesktop
{
    static class Program
    {
        private static readonly string[] BackendHosts = new string[]
        {
            "https://backend.rizeworldclasses.in",
            "http://192.168.31.223:5001",
            "http://192.168.31.19:5001",
            "http://192.168.31.17:5001",
            "http://localhost:5001",
            "http://127.0.0.1:5001"
        };

        private static readonly string[] DevHosts = new string[]
        {
            "https://rizeworldclasses.in",
            "http://localhost:5174",
            "http://192.168.31.223:5174",
            "http://192.168.31.19:5174",
            "http://192.168.31.17:5174"
        };

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            InstallShortcutIfNeeded();

            string targetUrl = ResolveAppUrl();
            while (string.IsNullOrEmpty(targetUrl))
            {
                DialogResult res = MessageBox.Show(
                    "RizeWorld Live Class server abhi reachable nahi hai (https://backend.rizeworldclasses.in).\n\n" +
                    "Kripya internet connection ya backend server status check karein.",
                    "RizeWorld Live Class - Server Offline",
                    MessageBoxButtons.RetryCancel,
                    MessageBoxIcon.Warning
                );

                if (res != DialogResult.Retry)
                {
                    return;
                }
                targetUrl = ResolveAppUrl();
            }

            LaunchDesktopWindow(targetUrl);
        }

        private static string ResolveAppUrl()
        {
            foreach (string host in BackendHosts)
            {
                if (IsUrlReachable(host + "/api/health"))
                {
                    return host + "/pc/";
                }
            }

            foreach (string dev in DevHosts)
            {
                if (IsUrlReachable(dev + "/"))
                {
                    return dev + "/";
                }
            }

            return null;
        }

        private static bool IsUrlReachable(string url)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
                req.Method = "GET";
                req.Timeout = 1500;
                req.ReadWriteTimeout = 1500;
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                {
                    int code = (int)resp.StatusCode;
                    return code >= 200 && code < 400;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void LaunchDesktopWindow(string url)
        {
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string profileDir = Path.Combine(localAppData, "RizeWorldLiveClass", "BrowserProfile");
            try { Directory.CreateDirectory(profileDir); } catch { }

            string browserExe = FindAppBrowser();
            if (!string.IsNullOrEmpty(browserExe))
            {
                string args = string.Format(
                    "--app=\"{0}\" --user-data-dir=\"{1}\" --window-size=1280,820 --no-first-run --disable-features=TranslateUI",
                    url,
                    profileDir
                );

                ProcessStartInfo psi = new ProcessStartInfo
                {
                    FileName = browserExe,
                    Arguments = args,
                    UseShellExecute = false
                };
                Process.Start(psi);
                return;
            }

            // Fallback to default system browser
            Process.Start(new ProcessStartInfo
            {
                FileName = url,
                UseShellExecute = true
            });
        }

        private static string FindAppBrowser()
        {
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string progFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string progFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);

            string[] candidates = new string[]
            {
                Path.Combine(progFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(progFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(localAppData, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(progFiles, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(progFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(localAppData, "Google", "Chrome", "Application", "chrome.exe")
            };

            foreach (string path in candidates)
            {
                if (!string.IsNullOrEmpty(path) && File.Exists(path))
                {
                    return path;
                }
            }
            return null;
        }

        private static void InstallShortcutIfNeeded()
        {
            try
            {
                string currentExe = Assembly.GetExecutingAssembly().Location;
                string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                string installDir = Path.Combine(localAppData, "RizeWorldLiveClass");
                string installedExe = Path.Combine(installDir, "RizeWorldLiveClass.exe");

                Directory.CreateDirectory(installDir);

                if (!string.Equals(Path.GetFullPath(currentExe), Path.GetFullPath(installedExe), StringComparison.OrdinalIgnoreCase))
                {
                    try { File.Copy(currentExe, installedExe, true); } catch { }
                }

                string targetExe = File.Exists(installedExe) ? installedExe : currentExe;
                string desktopDir = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                string shortcutPath = Path.Combine(desktopDir, "RizeWorld Live Class.lnk");

                if (!File.Exists(shortcutPath))
                {
                    Type shellType = Type.GetTypeFromProgID("WScript.Shell");
                    if (shellType != null)
                    {
                        object shell = Activator.CreateInstance(shellType);
                        object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { shortcutPath });
                        Type scType = shortcut.GetType();
                        scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { targetExe });
                        scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { installDir });
                        scType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { "RizeWorld Institute Live Class Desktop App" });
                        scType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, shortcut, new object[] { targetExe + ",0" });
                        scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
                    }
                }
            }
            catch
            {
                // Ignore shortcut creation errors so app always launches cleanly
            }
        }
    }
}

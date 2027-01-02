using System.Windows;
using KindnessOne.Legacy.Services;

namespace KindnessOne.Legacy
{
    public partial class App : Application
    {
        public static LocalVault Vault { get; private set; }
        public static ApiClient Api { get; private set; }
        public static AccountService Accounts { get; private set; }

        protected override void OnStartup(StartupEventArgs e)
        {
            base.OnStartup(e);
            Vault = new LocalVault();
            Api = new ApiClient();
            Accounts = new AccountService(Vault, Api);
            Accounts.StartBackgroundSync();
        }

        protected override void OnExit(ExitEventArgs e)
        {
            Accounts?.Dispose();
            Api?.Dispose();
            base.OnExit(e);
        }
    }
}

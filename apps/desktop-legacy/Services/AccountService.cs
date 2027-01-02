using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using System.Net.NetworkInformation;
using KindnessOne.Legacy.Models;

namespace KindnessOne.Legacy.Services
{
    public sealed class AccountService : IDisposable
    {
        private readonly LocalVault vault;
        private readonly ApiClient api;
        private readonly Timer timer;
        private readonly SemaphoreSlim syncLock = new SemaphoreSlim(1, 1);

        public AccountService(LocalVault localVault, ApiClient apiClient)
        {
            vault = localVault;
            api = apiClient;
            timer = new Timer(_ => Task.Run(SyncPendingAccounts), null, Timeout.Infinite, Timeout.Infinite);
            NetworkChange.NetworkAvailabilityChanged += OnNetworkChanged;
        }

        public event EventHandler SyncChanged;

        public void StartBackgroundSync()
        {
            timer.Change(TimeSpan.FromSeconds(5), TimeSpan.FromSeconds(30));
            Task.Run(SyncPendingAccounts);
        }

        private void OnNetworkChanged(object sender, NetworkAvailabilityEventArgs e)
        {
            if (e.IsAvailable) Task.Run(SyncPendingAccounts);
        }

        public async Task<LocalAccount> Register(string name, string identifier, string password, string role)
        {
            if (!NetworkInterface.GetIsNetworkAvailable())
                return vault.CreatePending(name, identifier, password, role);
            try
            {
                var auth = await api.Register(name, identifier, password, role);
                return SaveRemote(auth, identifier, password);
            }
            catch (ApiFailure) { throw; }
            catch (Exception error) when (IsConnectionError(error))
            {
                return vault.CreatePending(name, identifier, password, role);
            }
        }

        public async Task<LocalAccount> Login(string identifier, string password)
        {
            if (!NetworkInterface.GetIsNetworkAvailable())
            {
                var saved = vault.FindAndVerify(identifier, password);
                if (saved == null)
                    throw new InvalidOperationException("This account is not saved on this computer. Sign in online once, or create an account while offline.");
                return saved;
            }
            try
            {
                var auth = await api.Login(identifier, password);
                var existingPending = vault.FindAndVerify(identifier, password);
                if (existingPending != null && existingPending.SyncState == "PENDING")
                {
                    SaveRemoteTo(existingPending, auth);
                    return existingPending;
                }
                return SaveRemote(auth, identifier, password);
            }
            catch (ApiFailure failure)
            {
                var pending = vault.FindAndVerify(identifier, password);
                if (failure.StatusCode == 401 && pending != null && pending.SyncState == "PENDING")
                    return pending;
                throw;
            }
            catch (Exception error) when (IsConnectionError(error))
            {
                var local = vault.FindAndVerify(identifier, password);
                if (local == null) throw new InvalidOperationException("This account is not saved on this computer. Sign in online once, or create an account while offline.");
                return local;
            }
        }

        private LocalAccount SaveRemote(Dictionary<string, object> auth, string identifier, string password)
        {
            var user = ApiClient.AsObject(auth.ContainsKey("user") ? auth["user"] : null);
            var email = user.ContainsKey("email") ? Convert.ToString(user["email"]) : (identifier.Contains("@") ? identifier : null);
            var phone = user.ContainsKey("phone") ? Convert.ToString(user["phone"]) : (identifier.Contains("@") ? null : identifier);
            return vault.RememberOnline(
                Text(user, "id", null), Text(user, "name", "Kindness One user"), email, phone,
                Text(user, "role", "STUDENT"), password,
                Text(auth, "accessToken", null), Text(auth, "refreshToken", null));
        }

        private void SaveRemoteTo(LocalAccount account, Dictionary<string, object> auth)
        {
            var user = ApiClient.AsObject(auth.ContainsKey("user") ? auth["user"] : null);
            vault.SetRemote(account, Text(user, "id", null), Text(user, "name", account.Name),
                Text(user, "email", account.Email), Text(user, "phone", account.Phone),
                Text(user, "role", account.Role), Text(auth, "accessToken", null),
                Text(auth, "refreshToken", null));
        }

        public async Task SyncPendingAccounts()
        {
            if (!await syncLock.WaitAsync(0)) return;
            try
            {
                foreach (var account in vault.PendingAccounts())
                {
                    try
                    {
                        var password = vault.ReadPendingPassword(account);
                        var auth = await api.Register(account.Name, account.Identifier, password, account.Role);
                        SaveRemoteTo(account, auth);
                    }
                    catch (ApiFailure failure) when (failure.StatusCode == 409)
                    {
                        try
                        {
                            var password = vault.ReadPendingPassword(account);
                            var auth = await api.Login(account.Identifier, password);
                            SaveRemoteTo(account, auth);
                        }
                        catch (ApiFailure)
                        {
                            vault.SetSyncFailure(account.LocalId, "CONFLICT",
                                "This email or phone is already linked to another account. Sign in with that account to resolve it.");
                        }
                        catch (Exception error) when (IsConnectionError(error)) { }
                    }
                    catch (Exception error) when (IsConnectionError(error)) { }
                    catch (ApiFailure failure)
                    {
                        if (failure.StatusCode >= 400 && failure.StatusCode < 500)
                            vault.SetSyncFailure(account.LocalId, "NEEDS_REVIEW", failure.Message);
                    }
                    catch (Exception)
                    {
                        vault.SetSyncFailure(account.LocalId, "NEEDS_REVIEW", "Could not read the protected registration data.");
                    }
                    SyncChanged?.Invoke(this, EventArgs.Empty);
                }
            }
            finally { syncLock.Release(); }
        }

        private static string Text(Dictionary<string, object> data, string key, string fallback)
        {
            return data != null && data.ContainsKey(key) && data[key] != null ? Convert.ToString(data[key]) : fallback;
        }

        private static bool IsConnectionError(Exception error)
        {
            return error is HttpRequestException || error is TaskCanceledException;
        }

        public void Dispose()
        {
            NetworkChange.NetworkAvailabilityChanged -= OnNetworkChanged;
            timer.Dispose();
            syncLock.Dispose();
        }
    }
}

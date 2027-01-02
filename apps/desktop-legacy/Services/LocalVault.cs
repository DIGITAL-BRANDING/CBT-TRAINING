using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.Serialization.Json;
using System.Security.Cryptography;
using System.Text;
using KindnessOne.Legacy.Models;

namespace KindnessOne.Legacy.Services
{
    public sealed class LocalVault
    {
        private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("KindnessOne.Legacy.x86.v1");
        private readonly object gate = new object();
        private readonly string filePath;

        public LocalVault()
        {
            var directory = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Kindness One Legacy");
            Directory.CreateDirectory(directory);
            filePath = Path.Combine(directory, "vault.bin");
        }

        public LocalAccount CreatePending(string name, string identifier, string password, string role)
        {
            var email = identifier.Contains("@") ? identifier.Trim().ToLowerInvariant() : null;
            var phone = email == null ? NormalizePhone(identifier) : null;
            if (email != null)
            {
                try { email = new System.Net.Mail.MailAddress(email).Address; }
                catch (FormatException) { throw new InvalidOperationException("Enter a valid email address or phone number."); }
            }
            if (string.IsNullOrWhiteSpace(name) || (email == null && phone == null))
                throw new InvalidOperationException("Enter your name and a valid email or phone number.");
            if (password == null || password.Length < 8 || password.Length > 72)
                throw new InvalidOperationException("Your password must contain 8 to 72 characters.");
            if (!new[] { "STUDENT", "TEACHER", "AGENT", "GUARDIAN" }.Contains(role))
                throw new InvalidOperationException("Choose a valid account type.");

            var salt = new byte[16];
            using (var random = RandomNumberGenerator.Create()) random.GetBytes(salt);
            var account = new LocalAccount
            {
                LocalId = Guid.NewGuid().ToString("D"),
                Name = name.Trim(),
                Email = email,
                Phone = phone,
                Role = role,
                Salt = Convert.ToBase64String(salt),
                PasswordVerifier = Convert.ToBase64String(Derive(password, salt)),
                PendingPassword = Protect(Encoding.UTF8.GetBytes(password)),
                SyncState = "PENDING",
                SyncMessage = "Waiting for an internet connection.",
                CreatedAtUtc = DateTime.UtcNow.ToString("o")
            };
            Mutate(store =>
            {
                var normalized = NormalizeIdentifier(account.Identifier);
                if (store.Accounts.Any(item => NormalizeIdentifier(item.Identifier) == normalized))
                    throw new InvalidOperationException("An account with this email or phone is already saved on this computer. Sign in instead.");
                store.Accounts.Add(account);
            });
            EnsureStarterPack(account.LocalId);
            return account;
        }

        public LocalAccount RememberOnline(string remoteId, string name, string email, string phone, string role,
            string password, string accessToken, string refreshToken)
        {
            var salt = new byte[16];
            using (var random = RandomNumberGenerator.Create()) random.GetBytes(salt);
            LocalAccount account = null;
            Mutate(store =>
            {
                account = store.Accounts.FirstOrDefault(item => item.RemoteId == remoteId && remoteId != null);
                if (account == null)
                {
                    account = new LocalAccount { LocalId = Guid.NewGuid().ToString("D") };
                    store.Accounts.Add(account);
                }
                account.RemoteId = remoteId;
                account.Name = name;
                account.Email = email;
                account.Phone = phone;
                account.Role = role;
                account.Salt = Convert.ToBase64String(salt);
                account.PasswordVerifier = Convert.ToBase64String(Derive(password, salt));
                account.PendingPassword = null;
                account.AccessToken = accessToken;
                account.RefreshToken = refreshToken;
                account.SyncState = "SYNCED";
                account.SyncMessage = "Account is connected.";
                account.CreatedAtUtc = account.CreatedAtUtc ?? DateTime.UtcNow.ToString("o");
            });
            EnsureStarterPack(account.LocalId);
            return account;
        }

        public void EnsureStarterPack(string localId)
        {
            var existing = Read().QuestionPacks.Where(item => item.OwnerLocalId == localId).ToList();
            if (!existing.Any(item => item.Id == "starter-practice-v1-" + localId))
                SavePack(CreateStarterPack(localId, "PRACTICE", "Starter practice", "starter-practice-v1-" + localId));
            if (!existing.Any(item => item.Id == "starter-exam-v1-" + localId))
                SavePack(CreateStarterPack(localId, "EXAM", "Starter offline exam", "starter-exam-v1-" + localId));
        }

        private static OfflineQuestionPack CreateStarterPack(string localId, string mode, string exam, string packId)
        {
            return new OfflineQuestionPack
            {
                Id = packId,
                OwnerLocalId = localId,
                Exam = exam,
                Mode = mode,
                DurationSec = mode == "EXAM" ? 3600 : 0,
                Questions = CreateStarterQuestions()
            };
        }

        private static List<OfflineQuestion> CreateStarterQuestions()
        {
            return new List<OfflineQuestion>
            {
                Q("starter-eng-1", "ENG", "English Language", "Which word is a noun in “The child laughed”?", "B", "The", "child", "laughed", "Child names a person."),
                Q("starter-eng-2", "ENG", "English Language", "Choose the correctly spelled word.", "B", "neccessary", "necessary", "necesary", "Necessary is spelled with one c and two s letters."),
                Q("starter-eng-3", "ENG", "English Language", "What is the opposite of “ancient”?", "A", "modern", "old", "historic", "Modern means belonging to the present or recent times."),
                Q("starter-eng-4", "ENG", "English Language", "Choose the correct plural of “child”.", "B", "childs", "children", "childes", "Children is the irregular plural form."),
                Q("starter-mth-1", "MTH", "Mathematics", "What is 3/4 + 1/4?", "A", "1", "1/2", "3/8", "The denominators are equal, so 3/4 + 1/4 = 4/4 = 1."),
                Q("starter-mth-2", "MTH", "Mathematics", "What is 15% of 200?", "B", "20", "30", "40", "0.15 multiplied by 200 is 30."),
                Q("starter-mth-3", "MTH", "Mathematics", "Solve 3x = 21.", "B", "x = 6", "x = 7", "x = 8", "Divide both sides by 3 to get x = 7."),
                Q("starter-mth-4", "MTH", "Mathematics", "What is the perimeter of a square with side 5 cm?", "B", "10 cm", "20 cm", "25 cm", "A square has four equal sides, so 4 × 5 cm = 20 cm.")
            };
        }

        private static OfflineQuestion Q(string id, string subjectCode, string subjectName,
            string stem, string correct, string optionA, string optionB, string optionC, string explanation)
        {
            return new OfflineQuestion
            {
                Id = id, SubjectCode = subjectCode, SubjectName = subjectName, Stem = stem,
                CorrectLabel = correct, Explanation = explanation,
                Options = new List<OfflineOption>
                {
                    new OfflineOption { Label = "A", Text = optionA },
                    new OfflineOption { Label = "B", Text = optionB },
                    new OfflineOption { Label = "C", Text = optionC }
                }
            };
        }

        public LocalAccount GetAccount(string localId)
        {
            return Read().Accounts.FirstOrDefault(item => item.LocalId == localId);
        }

        public void SavePack(OfflineQuestionPack pack)
        {
            Mutate(store =>
            {
                store.QuestionPacks.RemoveAll(item => item.Id == pack.Id);
                store.QuestionPacks.Insert(0, pack);
            });
        }

        public IList<OfflineQuestionPack> PacksFor(string ownerLocalId)
        {
            return Read().QuestionPacks.Where(item => item.OwnerLocalId == ownerLocalId).ToList();
        }

        public void SaveResult(OfflineResult result)
        {
            Mutate(store =>
            {
                store.Results.RemoveAll(item => item.Id == result.Id);
                store.Results.Insert(0, result);
                store.Results = store.Results.Take(500).ToList();
            });
        }

        public IList<OfflineResult> ResultsFor(string ownerLocalId)
        {
            return Read().Results.Where(item => item.OwnerLocalId == ownerLocalId).ToList();
        }

        public void SetRemote(LocalAccount account, string remoteId, string name, string email,
            string phone, string role, string accessToken, string refreshToken)
        {
            Mutate(store =>
            {
                var saved = store.Accounts.FirstOrDefault(item => item.LocalId == account.LocalId);
                if (saved == null) return;
                saved.RemoteId = remoteId;
                saved.Name = name ?? saved.Name;
                saved.Email = email ?? saved.Email;
                saved.Phone = phone ?? saved.Phone;
                saved.Role = role ?? saved.Role;
                saved.AccessToken = accessToken;
                saved.RefreshToken = refreshToken;
                saved.PendingPassword = null;
                saved.SyncState = "SYNCED";
                saved.SyncMessage = "Account synced.";
            });
        }

        public void SetSyncFailure(string localId, string state, string message)
        {
            Mutate(store =>
            {
                var account = store.Accounts.FirstOrDefault(item => item.LocalId == localId);
                if (account != null)
                {
                    account.SyncState = state;
                    account.SyncMessage = message;
                }
            });
        }

        public LocalAccount FindAndVerify(string identifier, string password)
        {
            var normalized = NormalizeIdentifier(identifier);
            var rows = Read().Accounts;
            foreach (var account in rows.Where(item => NormalizeIdentifier(item.Identifier) == normalized))
            {
                try
                {
                    var salt = Convert.FromBase64String(account.Salt);
                    var expected = Convert.FromBase64String(account.PasswordVerifier);
                    var actual = Derive(password, salt);
                    if (FixedTimeEquals(expected, actual)) return account;
                }
                catch (FormatException) { }
            }
            return null;
        }

        public string ReadPendingPassword(LocalAccount account)
        {
            if (string.IsNullOrWhiteSpace(account.PendingPassword)) return null;
            return Encoding.UTF8.GetString(Unprotect(account.PendingPassword));
        }

        public IList<LocalAccount> PendingAccounts()
        {
            return Read().Accounts.Where(item => item.SyncState == "PENDING"
                && !string.IsNullOrWhiteSpace(item.PendingPassword)).ToList();
        }

        public LegacyStore Read()
        {
            lock (gate)
            {
                if (!File.Exists(filePath)) return LegacyStore.Empty();
                var encrypted = File.ReadAllBytes(filePath);
                var clear = ProtectedData.Unprotect(encrypted, Entropy, DataProtectionScope.CurrentUser);
                using (var stream = new MemoryStream(clear))
                {
                    var serializer = new DataContractJsonSerializer(typeof(LegacyStore));
                    var store = serializer.ReadObject(stream) as LegacyStore ?? LegacyStore.Empty();
                    store.Accounts = store.Accounts ?? new List<LocalAccount>();
                    store.QuestionPacks = store.QuestionPacks ?? new List<OfflineQuestionPack>();
                    store.Results = store.Results ?? new List<OfflineResult>();
                    return store;
                }
            }
        }

        private void Mutate(Action<LegacyStore> action)
        {
            lock (gate)
            {
                var store = Read();
                action(store);
                var serializer = new DataContractJsonSerializer(typeof(LegacyStore));
                byte[] clear;
                using (var stream = new MemoryStream())
                {
                    serializer.WriteObject(stream, store);
                    clear = stream.ToArray();
                }
                var encrypted = ProtectedData.Protect(clear, Entropy, DataProtectionScope.CurrentUser);
                var temporary = filePath + ".tmp";
                File.WriteAllBytes(temporary, encrypted);
                if (File.Exists(filePath)) File.Replace(temporary, filePath, null);
                else File.Move(temporary, filePath);
            }
        }

        private static string Protect(byte[] clear)
        {
            return Convert.ToBase64String(ProtectedData.Protect(clear, Entropy, DataProtectionScope.CurrentUser));
        }

        private static byte[] Unprotect(string encoded)
        {
            return ProtectedData.Unprotect(Convert.FromBase64String(encoded), Entropy, DataProtectionScope.CurrentUser);
        }

        private static byte[] Derive(string password, byte[] salt)
        {
            const int iterations = 220000;
            var passwordBytes = Encoding.UTF8.GetBytes(password);
            var firstBlock = new byte[salt.Length + 4];
            Buffer.BlockCopy(salt, 0, firstBlock, 0, salt.Length);
            firstBlock[firstBlock.Length - 1] = 1; // INT_32_BE(1), PBKDF2 block one.
            using (var hmac = new HMACSHA256(passwordBytes))
            {
                var u = hmac.ComputeHash(firstBlock);
                var derived = (byte[])u.Clone();
                for (var iteration = 1; iteration < iterations; iteration++)
                {
                    u = hmac.ComputeHash(u);
                    for (var index = 0; index < derived.Length; index++) derived[index] ^= u[index];
                }
                Array.Clear(passwordBytes, 0, passwordBytes.Length);
                Array.Clear(firstBlock, 0, firstBlock.Length);
                Array.Clear(u, 0, u.Length);
                return derived;
            }
        }

        private static bool FixedTimeEquals(byte[] left, byte[] right)
        {
            if (left == null || right == null || left.Length != right.Length) return false;
            var difference = 0;
            for (var i = 0; i < left.Length; i++) difference |= left[i] ^ right[i];
            return difference == 0;
        }

        public static string NormalizeIdentifier(string value)
        {
            if (string.IsNullOrWhiteSpace(value)) return string.Empty;
            return value.Contains("@")
                ? value.Trim().ToLowerInvariant()
                : NormalizePhone(value);
        }

        private static string NormalizePhone(string value)
        {
            if (string.IsNullOrWhiteSpace(value)) return null;
            var digits = new string(value.Where(char.IsDigit).ToArray());
            if (digits.StartsWith("234") && digits.Length == 13) digits = "0" + digits.Substring(3);
            if (digits.Length < 10 || digits.Length > 15) return null;
            return digits;
        }
    }
}

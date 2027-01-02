using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Net.NetworkInformation;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
using KindnessOne.Legacy.Models;
using KindnessOne.Legacy.Services;

namespace KindnessOne.Legacy
{
    public partial class MainWindow : Window
    {
        private LocalAccount currentAccount;
        private OfflineQuestionPack activePack;
        private int currentQuestionIndex;
        private readonly Dictionary<string, string> answers = new Dictionary<string, string>();
        private readonly HashSet<string> checkedAnswers = new HashSet<string>();
        private readonly DispatcherTimer examTimer = new DispatcherTimer();
        private int remainingSeconds;
        private bool creatingAccount;
        private bool isBusy;

        public MainWindow()
        {
            InitializeComponent();
            RoleBox.ItemsSource = new[]
            {
                new RoleChoice("STUDENT", "Student"),
                new RoleChoice("TEACHER", "Teacher"),
                new RoleChoice("AGENT", "Business owner / Reseller"),
                new RoleChoice("GUARDIAN", "Parent / Guardian")
            };
            RoleBox.DisplayMemberPath = "Title";
            RoleBox.SelectedIndex = 0;
            ExamBox.ItemsSource = new[] { "WAEC", "NECO", "JAMB" };
            ExamBox.SelectedIndex = 0;
            ModeBox.ItemsSource = new[]
            {
                new RoleChoice("PRACTICE", "Practice mode"),
                new RoleChoice("EXAM", "Timed exam")
            };
            ModeBox.DisplayMemberPath = "Title";
            ModeBox.SelectedIndex = 0;
            examTimer.Interval = TimeSpan.FromSeconds(1);
            examTimer.Tick += ExamTimer_Tick;
            App.Accounts.SyncChanged += AccountSyncChanged;
            ShowAuth(false);
        }

        private void AccountSyncChanged(object sender, EventArgs e)
        {
            Dispatcher.BeginInvoke(new Action(() =>
            {
                if (currentAccount == null) return;
                currentAccount = App.Vault.GetAccount(currentAccount.LocalId) ?? currentAccount;
                UpdateWorkspace();
            }));
        }

        private void ShowAuth(bool create)
        {
            creatingAccount = create;
            AuthView.Visibility = Visibility.Visible;
            WorkspaceView.Visibility = Visibility.Collapsed;
            AuthModeTitle.Text = create ? "Create your account" : "Welcome back";
            AuthModeHint.Text = create
                ? "Create an account online, or save a local account and sync it when you reconnect."
                : "Sign in online or use an account already saved on this computer.";
            NameLabel.Visibility = create ? Visibility.Visible : Visibility.Collapsed;
            NameBox.Visibility = create ? Visibility.Visible : Visibility.Collapsed;
            RoleLabel.Visibility = create ? Visibility.Visible : Visibility.Collapsed;
            RoleBox.Visibility = create ? Visibility.Visible : Visibility.Collapsed;
            AuthButton.Content = create ? "Create account" : "Sign in";
            ModeButton.Content = create ? "Already have an account? Sign in" : "New to Kindness One? Create an account";
            AuthMessage.Text = string.Empty;
        }

        private void ModeButton_Click(object sender, RoutedEventArgs e)
        {
            ShowAuth(!creatingAccount);
        }

        private async void AuthButton_Click(object sender, RoutedEventArgs e)
        {
            if (isBusy) return;
            var identifier = IdentifierBox.Text.Trim();
            var password = PasswordBox.Password;
            if (string.IsNullOrWhiteSpace(identifier) || string.IsNullOrWhiteSpace(password))
            {
                AuthMessage.Text = "Enter your email or phone number and password.";
                return;
            }
            if (creatingAccount && string.IsNullOrWhiteSpace(NameBox.Text))
            {
                AuthMessage.Text = "Enter your full name.";
                return;
            }

            SetBusy(true);
            try
            {
                if (creatingAccount)
                {
                    var role = RoleBox.SelectedItem as RoleChoice;
                    currentAccount = await App.Accounts.Register(NameBox.Text.Trim(), identifier, password,
                        role == null ? "STUDENT" : role.Code);
                }
                else
                {
                    currentAccount = await App.Accounts.Login(identifier, password);
                }
                PasswordBox.Clear();
                ShowWorkspace();
            }
            catch (Exception error)
            {
                AuthMessage.Text = Friendly(error.Message);
            }
            finally { SetBusy(false); }
        }

        private void SetBusy(bool value)
        {
            isBusy = value;
            AuthButton.IsEnabled = !value;
            ModeButton.IsEnabled = !value;
            AuthButton.Content = value ? "Please wait…" : creatingAccount ? "Create account" : "Sign in";
        }

        private void ShowWorkspace()
        {
            AuthView.Visibility = Visibility.Collapsed;
            WorkspaceView.Visibility = Visibility.Visible;
            HomePanel.Visibility = Visibility.Visible;
            PracticePanel.Visibility = Visibility.Collapsed;
            ResultPanel.Visibility = Visibility.Collapsed;
            UpdateWorkspace();
        }

        private void UpdateWorkspace()
        {
            if (currentAccount == null) return;
            currentAccount = App.Vault.GetAccount(currentAccount.LocalId) ?? currentAccount;
            AccountDisplay.Text = currentAccount.Name;
            GreetingText.Text = "Good to see you, " + FirstName(currentAccount.Name) + ".";
            var hasNetwork = NetworkInterface.GetIsNetworkAvailable();
            ConnectionStatus.Text = hasNetwork ? "Network detected" : "Offline";
            ConnectionStatus.Foreground = hasNetwork ? new SolidColorBrush(Color.FromRgb(35, 139, 82)) : new SolidColorBrush(Color.FromRgb(161, 59, 39));
            AccountSyncStatus.Text = currentAccount.SyncState == "SYNCED"
                ? "Account synced. Online services can use your online sign-in when internet is available."
                : currentAccount.SyncState == "CONFLICT" || currentAccount.SyncState == "NEEDS_REVIEW"
                    ? "Account sync needs attention: " + currentAccount.SyncMessage
                    : "Offline account saved on this computer. It will try to sync automatically when internet is available. " + currentAccount.SyncMessage;
            RefreshPacks();
            RefreshResults();
        }

        private void RefreshPacks()
        {
            var choices = App.Vault.PacksFor(currentAccount.LocalId)
                .Select(pack => new PackChoice(pack, pack.Exam + "  ·  " + pack.Mode + "  ·  " + pack.Questions.Count + " questions"))
                .ToList();
            PackBox.ItemsSource = choices;
            if (choices.Count > 0) PackBox.SelectedIndex = 0;
            PackSummary.Text = choices.Count == 0
                ? "No question packs are saved yet. Connect to download one."
                : choices.Count + " pack(s) available on this computer. No connection is needed to practise.";
        }

        private void RefreshResults()
        {
            ResultsList.ItemsSource = App.Vault.ResultsFor(currentAccount.LocalId)
                .Take(5)
                .Select(result => string.Format("{0}/{1} correct   ·   {2:dd MMM yyyy HH:mm}   ·   Saved on this computer",
                    result.Score, result.Total, ParseUtc(result.CompletedAtUtc)))
                .ToList();
        }

        private async void DownloadPack_Click(object sender, RoutedEventArgs e)
        {
            if (isBusy) return;
            if (string.IsNullOrWhiteSpace(currentAccount.AccessToken))
            {
                DownloadMessage.Text = "Sign in online once to download a full pack. The starter questions already saved on this computer remain usable offline.";
                return;
            }
            var subjects = new List<string>();
            if (EnglishBox.IsChecked == true) subjects.Add("ENG");
            if (MathBox.IsChecked == true) subjects.Add("MTH");
            if (PhysicsBox.IsChecked == true) subjects.Add("PHY");
            if (ChemistryBox.IsChecked == true) subjects.Add("CHM");
            var exam = Convert.ToString(ExamBox.SelectedItem) ?? "WAEC";
            var modeChoice = ModeBox.SelectedItem as RoleChoice;
            var mode = modeChoice == null ? "PRACTICE" : modeChoice.Code;
            if (exam == "JAMB") subjects = new List<string> { "ENG", "MTH", "PHY", "CHM" };
            if (subjects.Count == 0)
            {
                DownloadMessage.Text = "Choose at least one subject.";
                return;
            }

            DownloadButton.IsEnabled = false;
            DownloadButton.Content = "Downloading…";
            try
            {
                var response = await App.Api.DownloadOfflinePack(currentAccount.AccessToken, exam, subjects.ToArray(), 20, 60, mode);
                var pack = ParsePack(response, exam, mode);
                if (pack.Questions.Count == 0) throw new InvalidOperationException("The server returned an empty question pack.");
                App.Vault.SavePack(pack);
                DownloadMessage.Text = "Saved " + pack.Questions.Count + " questions. You can now use this pack offline.";
                RefreshPacks();
            }
            catch (Exception error)
            {
                DownloadMessage.Text = Friendly(error.Message);
            }
            finally
            {
                DownloadButton.IsEnabled = true;
                DownloadButton.Content = "Download for offline practice";
            }
        }

        private static OfflineQuestionPack ParsePack(Dictionary<string, object> response, string exam, string mode)
        {
            var pack = new OfflineQuestionPack
            {
                Id = "download-" + Guid.NewGuid().ToString("N"),
                Exam = exam + " offline practice",
                Mode = mode,
                DurationSec = Convert.ToInt32(Value(response, "durationSec") ?? 0),
                Questions = new List<OfflineQuestion>()
            };
            foreach (var subjectValue in Items(Value(response, "subjects")))
            {
                var subject = ApiClient.AsObject(subjectValue);
                var subjectCode = Text(subject, "code", "SUB");
                var subjectName = Text(subject, "name", subjectCode);
                foreach (var questionValue in Items(Value(subject, "questions")))
                {
                    var source = ApiClient.AsObject(questionValue);
                    var options = new List<OfflineOption>();
                    foreach (var optionValue in Items(Value(source, "options")))
                    {
                        var option = ApiClient.AsObject(optionValue);
                        options.Add(new OfflineOption { Label = Text(option, "label", ""), Text = Text(option, "text", "") });
                    }
                    pack.Questions.Add(new OfflineQuestion
                    {
                        Id = Text(source, "id", Guid.NewGuid().ToString("N")),
                        SubjectCode = subjectCode,
                        SubjectName = subjectName,
                        Stem = Text(source, "stem", ""),
                        CorrectLabel = Text(source, "correctLabel", null),
                        Explanation = Text(source, "explanation", ""),
                        Options = options
                    });
                }
            }
            return pack;
        }

        private static object Value(Dictionary<string, object> map, string key)
        {
            object value;
            return map != null && map.TryGetValue(key, out value) ? value : null;
        }

        private static IEnumerable<object> Items(object value)
        {
            var sequence = value as IEnumerable;
            if (sequence == null || value is string) yield break;
            foreach (var item in sequence) yield return item;
        }

        private static string Text(Dictionary<string, object> map, string key, string fallback)
        {
            var value = Value(map, key);
            return value == null ? fallback : Convert.ToString(value);
        }

        private void OpenPractice_Click(object sender, RoutedEventArgs e)
        {
            var choice = PackBox.SelectedItem as PackChoice;
            if (choice == null || choice.Pack.Questions.Count == 0)
            {
                MessageBox.Show("There are no saved questions to practise yet. Download a pack while online.", "CBT practice", MessageBoxButton.OK, MessageBoxImage.Information);
                return;
            }
            activePack = choice.Pack;
            currentQuestionIndex = 0;
            answers.Clear();
            checkedAnswers.Clear();
            HomePanel.Visibility = Visibility.Collapsed;
            ResultPanel.Visibility = Visibility.Collapsed;
            PracticePanel.Visibility = Visibility.Visible;
            PracticeTitle.Text = activePack.Exam + (activePack.Mode == "EXAM" ? " · timed exam" : " · practice mode");
            remainingSeconds = activePack.DurationSec;
            examTimer.Stop();
            if (activePack.Mode == "EXAM" && remainingSeconds > 0) examTimer.Start();
            DisplayQuestion();
        }

        private void ExamBox_SelectionChanged(object sender, SelectionChangedEventArgs e)
        {
            var jamb = Convert.ToString(ExamBox.SelectedItem) == "JAMB";
            if (EnglishBox == null || MathBox == null || PhysicsBox == null || ChemistryBox == null) return;
            PhysicsBox.Visibility = jamb ? Visibility.Collapsed : Visibility.Visible;
            ChemistryBox.Visibility = jamb ? Visibility.Collapsed : Visibility.Visible;
            if (jamb)
            {
                EnglishBox.IsChecked = true;
                MathBox.IsChecked = true;
                PhysicsBox.IsChecked = true;
                ChemistryBox.IsChecked = true;
            }
        }

        private void DisplayQuestion()
        {
            if (activePack == null || activePack.Questions.Count == 0) return;
            var question = activePack.Questions[currentQuestionIndex];
            SubjectText.Text = question.SubjectName;
            QuestionText.Text = question.Stem;
            QuestionCounter.Text = "Question " + (currentQuestionIndex + 1) + " of " + activePack.Questions.Count;
            UpdateAttemptedCounter();
            PreviousButton.IsEnabled = currentQuestionIndex > 0;
            NextButton.IsEnabled = currentQuestionIndex < activePack.Questions.Count - 1;
            var isExam = activePack.Mode == "EXAM";
            CheckButton.Visibility = isExam ? Visibility.Collapsed : Visibility.Visible;
            OptionsPanel.Children.Clear();
            foreach (var option in question.Options ?? new List<OfflineOption>())
            {
                var row = new RadioButton
                {
                    GroupName = "options-" + currentQuestionIndex,
                    Tag = option.Label,
                    IsChecked = answers.ContainsKey(question.Id) && answers[question.Id] == option.Label,
                    Margin = new Thickness(0, 4, 0, 8),
                    Padding = new Thickness(12, 12, 12, 12),
                    FontSize = 16,
                    Background = new SolidColorBrush(Color.FromRgb(255, 252, 246)),
                    BorderBrush = new SolidColorBrush(Color.FromRgb(228, 221, 208)),
                    BorderThickness = new Thickness(1),
                    Content = option.Label + "     " + option.Text
                };
                row.Checked += Option_Checked;
                OptionsPanel.Children.Add(row);
            }
            var wasChecked = checkedAnswers.Contains(question.Id);
            CheckButton.Content = wasChecked ? "Answer checked" : "Check answer";
            CheckButton.IsEnabled = !wasChecked;
            FeedbackBox.Visibility = !isExam && wasChecked ? Visibility.Visible : Visibility.Collapsed;
            if (wasChecked)
            {
                string answer;
                var selected = answers.TryGetValue(question.Id, out answer) ? answer : "No answer";
                var isCorrect = selected == question.CorrectLabel;
                FeedbackText.Text = isCorrect
                    ? "Correct. " + question.Explanation
                    : "Not correct. Correct answer: " + question.CorrectLabel + ". " + question.Explanation;
                FeedbackBox.Background = new SolidColorBrush(isCorrect ? Color.FromRgb(221, 244, 235) : Color.FromRgb(255, 232, 224));
                FeedbackText.Foreground = new SolidColorBrush(isCorrect ? Color.FromRgb(21, 90, 67) : Color.FromRgb(133, 51, 34));
            }
        }

        private void Option_Checked(object sender, RoutedEventArgs e)
        {
            var option = sender as RadioButton;
            if (option == null || activePack == null) return;
            var questionId = activePack.Questions[currentQuestionIndex].Id;
            answers[questionId] = Convert.ToString(option.Tag);
            checkedAnswers.Remove(questionId);
            FeedbackBox.Visibility = Visibility.Collapsed;
            CheckButton.Content = "Check answer";
            CheckButton.IsEnabled = true;
            UpdateAttemptedCounter();
        }

        private void Previous_Click(object sender, RoutedEventArgs e)
        {
            if (currentQuestionIndex > 0) { currentQuestionIndex--; DisplayQuestion(); }
        }

        private void Next_Click(object sender, RoutedEventArgs e)
        {
            if (activePack != null && currentQuestionIndex < activePack.Questions.Count - 1) { currentQuestionIndex++; DisplayQuestion(); }
        }

        private void Window_PreviewKeyDown(object sender, System.Windows.Input.KeyEventArgs e)
        {
            if (PracticePanel.Visibility != Visibility.Visible || activePack == null) return;
            if (e.Key == System.Windows.Input.Key.Right || e.Key == System.Windows.Input.Key.N)
                Next_Click(sender, e);
            else if (e.Key == System.Windows.Input.Key.Left || e.Key == System.Windows.Input.Key.P)
                Previous_Click(sender, e);
            else if (e.Key == System.Windows.Input.Key.S)
                SubmitPractice_Click(sender, e);
            else if (e.Key == System.Windows.Input.Key.C && activePack.Mode != "EXAM")
                CheckAnswer_Click(sender, e);
            else
            {
                var choiceIndex = e.Key == System.Windows.Input.Key.D1 || e.Key == System.Windows.Input.Key.NumPad1 ? 0
                    : e.Key == System.Windows.Input.Key.D2 || e.Key == System.Windows.Input.Key.NumPad2 ? 1
                    : e.Key == System.Windows.Input.Key.D3 || e.Key == System.Windows.Input.Key.NumPad3 ? 2
                    : e.Key == System.Windows.Input.Key.D4 || e.Key == System.Windows.Input.Key.NumPad4 ? 3 : -1;
                if (choiceIndex >= 0 && choiceIndex < OptionsPanel.Children.Count)
                {
                    var option = OptionsPanel.Children[choiceIndex] as RadioButton;
                    if (option != null) option.IsChecked = true;
                }
                else return;
            }
            e.Handled = true;
        }

        private void CheckAnswer_Click(object sender, RoutedEventArgs e)
        {
            if (activePack == null || activePack.Mode == "EXAM") return;
            var question = activePack.Questions[currentQuestionIndex];
            if (!answers.ContainsKey(question.Id))
            {
                FeedbackBox.Visibility = Visibility.Visible;
                FeedbackBox.Background = new SolidColorBrush(Color.FromRgb(255, 244, 212));
                FeedbackText.Foreground = new SolidColorBrush(Color.FromRgb(94, 68, 15));
                FeedbackText.Text = "Choose an option before checking your answer.";
                return;
            }
            checkedAnswers.Add(question.Id);
            DisplayQuestion();
        }

        private void SubmitPractice_Click(object sender, RoutedEventArgs e)
        {
            CompletePractice(false);
        }

        private void CompletePractice(bool automatic)
        {
            if (activePack == null) return;
            var isExam = activePack.Mode == "EXAM";
            if (!automatic)
            {
                var message = isExam ? "Submit this timed exam and save the result on this computer?" : "Submit this practice and save the result on this computer?";
                var confirm = MessageBox.Show(message, isExam ? "Submit exam" : "Submit practice", MessageBoxButton.YesNo, MessageBoxImage.Question);
                if (confirm != MessageBoxResult.Yes) return;
            }
            examTimer.Stop();
            var score = activePack.Questions.Count(question =>
            {
                string selected;
                return answers.TryGetValue(question.Id, out selected) && selected == question.CorrectLabel;
            });
            App.Vault.SaveResult(new OfflineResult
            {
                Id = Guid.NewGuid().ToString("D"),
                OwnerLocalId = currentAccount.LocalId,
                Score = score,
                Total = activePack.Questions.Count,
                CompletedAtUtc = DateTime.UtcNow.ToString("o"),
                SyncState = "LOCAL_ONLY"
            });
            ResultScoreText.Text = score + " / " + activePack.Questions.Count + " correct";
            PracticePanel.Visibility = Visibility.Collapsed;
            HomePanel.Visibility = Visibility.Collapsed;
            ResultPanel.Visibility = Visibility.Visible;
            RefreshResults();
        }

        private void ExamTimer_Tick(object sender, EventArgs e)
        {
            if (activePack == null || activePack.Mode != "EXAM") { examTimer.Stop(); return; }
            remainingSeconds--;
            UpdateAttemptedCounter();
            if (remainingSeconds <= 0)
            {
                examTimer.Stop();
                MessageBox.Show("Time is up. Your answers will be submitted and saved on this computer.", "Exam completed", MessageBoxButton.OK, MessageBoxImage.Information);
                CompletePractice(true);
            }
        }

        private void UpdateAttemptedCounter()
        {
            if (activePack != null && activePack.Mode == "EXAM")
            {
                var safeSeconds = Math.Max(0, remainingSeconds);
                AttemptedCounter.Text = answers.Count + " answered   ·   " + (safeSeconds / 60).ToString("00") + ":" + (safeSeconds % 60).ToString("00");
            }
            else AttemptedCounter.Text = answers.Count + " answered";
        }

        private void BackToWorkspace_Click(object sender, RoutedEventArgs e)
        {
            examTimer.Stop();
            PracticePanel.Visibility = Visibility.Collapsed;
            ResultPanel.Visibility = Visibility.Collapsed;
            HomePanel.Visibility = Visibility.Visible;
            activePack = null;
            currentQuestionIndex = 0;
            UpdateWorkspace();
        }

        private void OnlineServices_Click(object sender, RoutedEventArgs e)
        {
            try
            {
                Process.Start(new ProcessStartInfo("https://cbt.k-tech.com.ng/#/services") { UseShellExecute = true });
            }
            catch
            {
                MessageBox.Show("Open https://cbt.k-tech.com.ng/#/services in a browser while connected to the internet.", "Online services", MessageBoxButton.OK, MessageBoxImage.Information);
            }
        }

        private void SignOut_Click(object sender, RoutedEventArgs e)
        {
            currentAccount = null;
            activePack = null;
            PasswordBox.Clear();
            ShowAuth(false);
        }

        private static string Friendly(string message)
        {
            if (string.IsNullOrWhiteSpace(message)) return "The request could not be completed. Please try again.";
            return message;
        }

        private static string FirstName(string name)
        {
            return string.IsNullOrWhiteSpace(name) ? "there" : name.Trim().Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "there";
        }

        private static DateTime ParseUtc(string value)
        {
            DateTime date;
            return DateTime.TryParse(value, out date) ? date.ToLocalTime() : DateTime.Now;
        }

        private sealed class RoleChoice
        {
            public RoleChoice(string code, string title) { Code = code; Title = title; }
            public string Code { get; private set; }
            public string Title { get; private set; }
        }

        private sealed class PackChoice
        {
            public PackChoice(OfflineQuestionPack pack, string title) { Pack = pack; Title = title; }
            public OfflineQuestionPack Pack { get; private set; }
            public string Title { get; private set; }
        }
    }
}

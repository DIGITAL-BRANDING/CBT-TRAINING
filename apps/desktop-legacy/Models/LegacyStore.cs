using System.Collections.Generic;
using System.Runtime.Serialization;

namespace KindnessOne.Legacy.Models
{
    [DataContract]
    public sealed class LegacyStore
    {
        [DataMember(Name = "version")] public int Version { get; set; }
        [DataMember(Name = "accounts")] public List<LocalAccount> Accounts { get; set; }
        [DataMember(Name = "questionPacks")] public List<OfflineQuestionPack> QuestionPacks { get; set; }
        [DataMember(Name = "results")] public List<OfflineResult> Results { get; set; }

        public static LegacyStore Empty()
        {
            return new LegacyStore
            {
                Version = 1,
                Accounts = new List<LocalAccount>(),
                QuestionPacks = new List<OfflineQuestionPack>(),
                Results = new List<OfflineResult>()
            };
        }
    }

    [DataContract]
    public sealed class OfflineQuestionPack
    {
        [DataMember(Name = "id")] public string Id { get; set; }
        [DataMember(Name = "ownerLocalId")] public string OwnerLocalId { get; set; }
        [DataMember(Name = "exam")] public string Exam { get; set; }
        [DataMember(Name = "mode")] public string Mode { get; set; }
        [DataMember(Name = "durationSec")] public int DurationSec { get; set; }
        [DataMember(Name = "subjects")] public List<OfflineQuestion> Questions { get; set; }
    }

    [DataContract]
    public sealed class OfflineQuestion
    {
        [DataMember(Name = "id")] public string Id { get; set; }
        [DataMember(Name = "subjectCode")] public string SubjectCode { get; set; }
        [DataMember(Name = "subjectName")] public string SubjectName { get; set; }
        [DataMember(Name = "year")] public int? Year { get; set; }
        [DataMember(Name = "stem")] public string Stem { get; set; }
        [DataMember(Name = "options")] public List<OfflineOption> Options { get; set; }
        [DataMember(Name = "correctLabel")] public string CorrectLabel { get; set; }
        [DataMember(Name = "explanation")] public string Explanation { get; set; }
    }

    [DataContract]
    public sealed class OfflineOption
    {
        [DataMember(Name = "label")] public string Label { get; set; }
        [DataMember(Name = "text")] public string Text { get; set; }
    }

    [DataContract]
    public sealed class OfflineResult
    {
        [DataMember(Name = "id")] public string Id { get; set; }
        [DataMember(Name = "ownerLocalId")] public string OwnerLocalId { get; set; }
        [DataMember(Name = "score")] public int Score { get; set; }
        [DataMember(Name = "total")] public int Total { get; set; }
        [DataMember(Name = "completedAtUtc")] public string CompletedAtUtc { get; set; }
        [DataMember(Name = "syncState")] public string SyncState { get; set; }
    }
}

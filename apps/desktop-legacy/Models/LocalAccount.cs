using System.Runtime.Serialization;

namespace KindnessOne.Legacy.Models
{
    [DataContract]
    public sealed class LocalAccount
    {
        [DataMember(Name = "localId")] public string LocalId { get; set; }
        [DataMember(Name = "remoteId")] public string RemoteId { get; set; }
        [DataMember(Name = "name")] public string Name { get; set; }
        [DataMember(Name = "email")] public string Email { get; set; }
        [DataMember(Name = "phone")] public string Phone { get; set; }
        [DataMember(Name = "role")] public string Role { get; set; }
        [DataMember(Name = "salt")] public string Salt { get; set; }
        [DataMember(Name = "passwordVerifier")] public string PasswordVerifier { get; set; }
        [DataMember(Name = "pendingPassword")] public string PendingPassword { get; set; }
        [DataMember(Name = "accessToken")] public string AccessToken { get; set; }
        [DataMember(Name = "refreshToken")] public string RefreshToken { get; set; }
        [DataMember(Name = "syncState")] public string SyncState { get; set; }
        [DataMember(Name = "syncMessage")] public string SyncMessage { get; set; }
        [DataMember(Name = "createdAtUtc")] public string CreatedAtUtc { get; set; }

        public string Identifier
        {
            get { return !string.IsNullOrWhiteSpace(Email) ? Email : Phone; }
        }
    }
}

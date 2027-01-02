using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace KindnessOne.Legacy.Services
{
    public sealed class ApiFailure : Exception
    {
        public ApiFailure(int statusCode, string message) : base(message) { StatusCode = statusCode; }
        public int StatusCode { get; private set; }
    }

    public sealed class ApiClient : IDisposable
    {
        public const string BaseUrl = "https://cbt.k-tech.com.ng/v1";
        private readonly HttpClient http;
        private readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024 };

        public ApiClient()
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            http = new HttpClient { BaseAddress = new Uri(BaseUrl.TrimEnd('/') + "/"), Timeout = TimeSpan.FromSeconds(30) };
        }

        public Task<Dictionary<string, object>> Register(string name, string identifier, string password, string role)
        {
            var body = new Dictionary<string, object>
            {
                ["name"] = name.Trim(),
                ["password"] = password,
                ["role"] = role,
                [identifier.Contains("@") ? "email" : "phone"] = identifier.Trim()
            };
            return Post("auth/register", body);
        }

        public Task<Dictionary<string, object>> Login(string identifier, string password)
        {
            return Post("auth/login", new Dictionary<string, object>
            {
                ["identifier"] = identifier.Trim(), ["password"] = password
            });
        }

        public Task<Dictionary<string, object>> DownloadOfflinePack(string accessToken, string exam, string[] subjects,
            int perSubject, int durationMinutes, string mode)
        {
            return Post("sessions/offline-pack", new Dictionary<string, object>
            {
                ["exam"] = exam, ["subjects"] = subjects, ["mode"] = mode,
                ["perSubject"] = perSubject, ["durationMinutes"] = durationMinutes,
                ["shuffleQuestions"] = true, ["shuffleOptions"] = false
            }, accessToken);
        }

        private async Task<Dictionary<string, object>> Post(string path, Dictionary<string, object> body, string token = null)
        {
            var content = new StringContent(json.Serialize(body), Encoding.UTF8, "application/json");
            using (var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = content })
            {
                if (!string.IsNullOrWhiteSpace(token)) request.Headers.Authorization =
                    new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", token);
                HttpResponseMessage response;
                try { response = await http.SendAsync(request).ConfigureAwait(false); }
                catch (TaskCanceledException) { throw; }
                catch (HttpRequestException) { throw; }
                using (response)
                {
                    var text = await response.Content.ReadAsStringAsync().ConfigureAwait(false);
                    Dictionary<string, object> result = null;
                    try { result = json.Deserialize<Dictionary<string, object>>(text); } catch { }
                    if (!response.IsSuccessStatusCode)
                    {
                        var message = result != null && result.ContainsKey("message")
                            ? Convert.ToString(result["message"]) : "The server could not complete the request.";
                        throw new ApiFailure((int)response.StatusCode, message);
                    }
                    return result ?? new Dictionary<string, object>();
                }
            }
        }

        public static Dictionary<string, object> AsObject(object value)
        {
            return value as Dictionary<string, object> ?? new Dictionary<string, object>();
        }

        public void Dispose() { http.Dispose(); }
    }
}

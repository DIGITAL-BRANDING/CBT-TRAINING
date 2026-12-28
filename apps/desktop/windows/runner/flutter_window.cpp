#include "flutter_window.h"

#include <optional>
#include <commdlg.h>
#include <shellapi.h>
#include <cwchar>
#include <vector>

#include "flutter/generated_plugin_registrant.h"
#include "utils.h"
#include "resource.h"

namespace {
std::wstring WideText(const std::string& text) {
  if (text.empty()) return {};
  int length = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text.data(),
                                   static_cast<int>(text.size()), nullptr, 0);
  if (length <= 0) return {};
  std::wstring result(length, L'\0');
  MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text.data(),
                      static_cast<int>(text.size()), result.data(), length);
  return result;
}
bool ShowDesktopAlert(HWND owner, const std::wstring& title,
                      const std::wstring& message) {
  NOTIFYICONDATAW icon = {};
  icon.cbSize = sizeof(icon);
  icon.hWnd = owner;
  icon.uID = 1;
  icon.uFlags = NIF_ICON | NIF_TIP;
  icon.hIcon = LoadIconW(GetModuleHandleW(nullptr), MAKEINTRESOURCEW(IDI_APP_ICON));
  wcscpy_s(icon.szTip, L"Kindness One");
  Shell_NotifyIconW(NIM_ADD, &icon);
  icon.uFlags = NIF_INFO;
  icon.dwInfoFlags = NIIF_INFO;
  wcsncpy_s(icon.szInfoTitle, title.c_str(), _TRUNCATE);
  wcsncpy_s(icon.szInfo, message.c_str(), _TRUNCATE);
  return Shell_NotifyIconW(NIM_MODIFY, &icon) != FALSE;
}
}  // namespace

FlutterWindow::FlutterWindow(const flutter::DartProject& project)
    : project_(project) {}

FlutterWindow::~FlutterWindow() {}

bool FlutterWindow::OnCreate() {
  if (!Win32Window::OnCreate()) {
    return false;
  }

  RECT frame = GetClientArea();

  // The size here must match the window dimensions to avoid unnecessary surface
  // creation / destruction in the startup path.
  flutter_controller_ = std::make_unique<flutter::FlutterViewController>(
      frame.right - frame.left, frame.bottom - frame.top, project_);
  // Ensure that basic setup of the controller was successful.
  if (!flutter_controller_->engine() || !flutter_controller_->view()) {
    return false;
  }
  RegisterPlugins(flutter_controller_->engine());
  notification_channel_ = std::make_unique<flutter::MethodChannel<flutter::EncodableValue>>(
      flutter_controller_->engine()->messenger(), "kindness.one/notifications",
      &flutter::StandardMethodCodec::GetInstance());
  notification_channel_->SetMethodCallHandler(
      [this](const auto& call, auto result) {
        if (call.method_name() != "show") {
          result->NotImplemented();
          return;
        }
        const auto* args = call.arguments();
        const auto* values = args ? std::get_if<flutter::EncodableList>(args) : nullptr;
        if (!values || values->size() != 2) {
          result->Error("arguments", "Expected a title and message.");
          return;
        }
        const auto* title = std::get_if<std::string>(&(*values)[0]);
        const auto* body = std::get_if<std::string>(&(*values)[1]);
        if (!title || !body) {
          result->Error("arguments", "Expected a title and message.");
          return;
        }
        result->Success(flutter::EncodableValue(ShowDesktopAlert(
            GetHandle(), WideText(*title), WideText(*body))));
      });
  file_channel_ = std::make_unique<flutter::MethodChannel<flutter::EncodableValue>>(
      flutter_controller_->engine()->messenger(), "kindness.one/files",
      &flutter::StandardMethodCodec::GetInstance());
  HWND owner = flutter_controller_->view()->GetNativeWindow();
  file_channel_->SetMethodCallHandler(
      [owner](const auto& call, auto result) {
        if (call.method_name() != "pickTeacherDocument") {
          result->NotImplemented();
          return;
        }
        std::vector<wchar_t> path(32768, L'\0');
        OPENFILENAMEW dialog = {};
        dialog.lStructSize = sizeof(dialog);
        dialog.hwndOwner = owner;
        dialog.lpstrFilter = L"Documents (*.pdf;*.jpg;*.jpeg;*.png;*.webp)\0*.pdf;*.jpg;*.jpeg;*.png;*.webp\0\0";
        dialog.lpstrFile = path.data();
        dialog.nMaxFile = static_cast<DWORD>(path.size());
        dialog.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
        if (GetOpenFileNameW(&dialog)) {
          result->Success(flutter::EncodableValue(Utf8FromUtf16(path.data())));
        } else if (CommDlgExtendedError() != 0) {
          result->Error("file_dialog", "Could not open the file dialog.");
        } else {
          result->Success();
        }
      });
  SetChildContent(flutter_controller_->view()->GetNativeWindow());

  flutter_controller_->engine()->SetNextFrameCallback([&]() {
    this->Show();
  });

  // Flutter can complete the first frame before the "show window" callback is
  // registered. The following call ensures a frame is pending to ensure the
  // window is shown. It is a no-op if the first frame hasn't completed yet.
  flutter_controller_->ForceRedraw();

  return true;
}

void FlutterWindow::OnDestroy() {
  NOTIFYICONDATAW icon = {};
  icon.cbSize = sizeof(icon);
  icon.hWnd = GetHandle();
  icon.uID = 1;
  Shell_NotifyIconW(NIM_DELETE, &icon);
  notification_channel_ = nullptr;
  file_channel_ = nullptr;
  if (flutter_controller_) {
    flutter_controller_ = nullptr;
  }

  Win32Window::OnDestroy();
}

LRESULT
FlutterWindow::MessageHandler(HWND hwnd, UINT const message,
                              WPARAM const wparam,
                              LPARAM const lparam) noexcept {
  // Give Flutter, including plugins, an opportunity to handle window messages.
  if (flutter_controller_) {
    std::optional<LRESULT> result =
        flutter_controller_->HandleTopLevelWindowProc(hwnd, message, wparam,
                                                      lparam);
    if (result) {
      return *result;
    }
  }

  switch (message) {
    case WM_FONTCHANGE:
      flutter_controller_->engine()->ReloadSystemFonts();
      break;
  }

  return Win32Window::MessageHandler(hwnd, message, wparam, lparam);
}

class AppUser {
  const AppUser({
    required this.id,
    required this.name,
    required this.role,
    this.email,
    this.phone,
  });

  final String id;
  final String name;
  final String role;
  final String? email;
  final String? phone;

  factory AppUser.fromJson(Map<String, dynamic> json) => AppUser(
        id: json['id']?.toString() ?? '',
        name: json['name']?.toString() ?? 'Kindness One user',
        role: json['role']?.toString().toUpperCase() ?? 'STUDENT',
        email: json['email']?.toString(),
        phone: json['phone']?.toString(),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'role': role,
        'email': email,
        'phone': phone,
      };
}

class AuthSession {
  const AuthSession({
    required this.accessToken,
    required this.refreshToken,
    required this.user,
    this.isOffline = false,
  });

  final String accessToken;
  final String refreshToken;
  final AppUser user;
  final bool isOffline;

  factory AuthSession.fromJson(Map<String, dynamic> json) => AuthSession(
        accessToken: json['accessToken']?.toString() ?? '',
        refreshToken: json['refreshToken']?.toString() ?? '',
        user: AppUser.fromJson(Map<String, dynamic>.from(json['user'] as Map)),
        isOffline: json['isOffline'] == true,
      );

  Map<String, dynamic> toJson() => {
        'accessToken': accessToken,
        'refreshToken': refreshToken,
        'user': user.toJson(),
        'isOffline': isOffline,
      };

  AuthSession copyWith({String? accessToken, String? refreshToken, AppUser? user, bool? isOffline}) => AuthSession(
        accessToken: accessToken ?? this.accessToken,
        refreshToken: refreshToken ?? this.refreshToken,
        user: user ?? this.user,
        isOffline: isOffline ?? this.isOffline,
      );
}

class DesktopServiceRoute {
  const DesktopServiceRoute(this.workspace, {this.roles = allRoles});
  final String workspace;
  final List<String> roles;

  static const allRoles = [
    'STUDENT',
    'TEACHER',
    'AGENT',
    'GUARDIAN',
    'ADMIN',
    'EDITOR',
  ];
  static const routes = <String, DesktopServiceRoute>{
    'CBT Practice & Exams': DesktopServiceRoute(
      'CBT Practice',
      roles: ['STUDENT'],
    ),
    'Question Bank': DesktopServiceRoute('Question bank'),
    'Science Class': DesktopServiceRoute('Science class'),
    'Results & Progress': DesktopServiceRoute('My results'),
    'Education News': DesktopServiceRoute('Education news'),
    'Books & Resources': DesktopServiceRoute('Books and resources'),
    'Student Help Desk': DesktopServiceRoute('Student help desk'),
    'Find a Teacher': DesktopServiceRoute(
      'Find a teacher',
      roles: ['STUDENT', 'GUARDIAN'],
    ),
    'Teacher Workspace': DesktopServiceRoute(
      'Teacher profile',
      roles: ['TEACHER'],
    ),
    'Teacher Assessments': DesktopServiceRoute(
      'Assessments',
      roles: ['TEACHER'],
    ),
    'Lesson Requests': DesktopServiceRoute(
      'Lesson requests',
      roles: ['TEACHER'],
    ),
    'Parent & Guardian': DesktopServiceRoute('Overview', roles: ['GUARDIAN']),
    'Agent & Reseller': DesktopServiceRoute('Overview', roles: ['AGENT']),
    'Exam PINs & Tokens': DesktopServiceRoute('Exam PINs'),
    'Result Checking': DesktopServiceRoute('Result checks'),
    'JAMB Services': DesktopServiceRoute('JAMB services'),
    'Airtime (VTU)': DesktopServiceRoute('Airtime'),
    'Data Bundles (VTU)': DesktopServiceRoute('Data bundles'),
    'NIN Verification': DesktopServiceRoute('NIN verification'),
    'BVN Verification': DesktopServiceRoute('BVN verification'),
    'Wallet & Transfers': DesktopServiceRoute('Wallet'),
    'Orders & Transactions': DesktopServiceRoute('My service orders'),
  };
}

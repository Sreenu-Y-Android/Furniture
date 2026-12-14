import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:furniturehub/customer/shell.dart';
import 'package:furniturehub/session.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets('profile updates as soon as someone signs in', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await session.load();
    await tester.pumpWidget(const MaterialApp(home: CustomerShell()));
    await tester.tap(find.text('Profile').last);
    await tester.pump();
    expect(find.text('Sign in'), findsOneWidget);

    session.user = {'name': 'Asha', 'email': 'asha@example.com', 'role': 'customer', 'dealer': null};
    session.setDark(false); // any change notifies listeners
    await tester.pump();
    expect(find.text('Asha'), findsOneWidget);
  });
}

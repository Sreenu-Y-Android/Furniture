// Needs a local server (npm run dev:local) and its demo accounts:
//   flutter test integration_test --dart-define=API_BASE=http://10.0.2.2:5050/api
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:furniturehub/main.dart' as app;
import 'package:furniturehub/session.dart';
import 'package:integration_test/integration_test.dart';

const demoPassword = 'demo12345'; // local seed accounts only, see server/src/demo.js

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  Future<void> waitFor(WidgetTester tester, Finder finder) async {
    for (var i = 0; i < 150; i++) {
      await tester.pump(const Duration(milliseconds: 200));
      if (finder.evaluate().isNotEmpty) return;
    }
    fail('Timed out waiting for $finder');
  }

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await waitFor(tester, finder);
    await tester.ensureVisible(finder.first);
    await tester.pump(const Duration(milliseconds: 600));
    await tester.tap(finder.first);
    await tester.pump(const Duration(milliseconds: 600));
  }

  Future<void> signIn(WidgetTester tester, String email) async {
    await tap(tester, find.text('Profile'));
    await tap(tester, find.widgetWithText(FilledButton, 'Sign in'));
    await waitFor(tester, find.byType(TextFormField));
    await tester.enterText(find.byType(TextFormField).at(0), email);
    await tester.enterText(find.byType(TextFormField).at(1), demoPassword);
    await tap(tester, find.widgetWithText(FilledButton, 'Sign in').last);
  }

  testWidgets('customer orders, then the dealer confirms it', (tester) async {
    await app.main();
    await waitFor(tester, find.text('Shop by Category'));
    if (session.user != null) session.logout();
    await tester.pump(const Duration(seconds: 1));

    await signIn(tester, 'customer@demo.local');
    await waitFor(tester, find.text('Demo Customer'));
    expect(session.role, Role.customer);

    await tap(tester, find.text('Categories'));
    await tap(tester, find.text('Sofas'));
    await tap(tester, find.text('3-Seater Fabric Sofa'));
    await tap(tester, find.text('Buy Now'));
    await tap(tester, find.text('Proceed to checkout'));
    await waitFor(tester, find.byType(TextFormField));
    await tester.enterText(find.byType(TextFormField).at(2), '1 Test Street');
    await tester.enterText(find.byType(TextFormField).at(4), '500029');
    await tap(tester, find.text('Place order'));
    await waitFor(tester, find.textContaining('· Sri Sai Furniture'));
    final orderId = (tester.widget<Text>(find.textContaining('· Sri Sai Furniture').first).data!).split(' ').first;

    await tester.pageBack(); // leave the orders page
    await tester.pump(const Duration(seconds: 1));
    session.logout();
    await tester.pump(const Duration(seconds: 2));
    await signIn(tester, 'dealer@demo.local');
    await waitFor(tester, find.text('Payout due'));
    expect(session.role, Role.dealer);
    expect(find.text('Wishlist'), findsNothing); // no shopping tabs for dealers

    await tap(tester, find.text('Orders'));
    await waitFor(tester, find.text('$orderId · Placed'));
    await tap(tester, find.widgetWithText(FilledButton, 'Confirm'));
    await waitFor(tester, find.text('$orderId · Confirmed'));
    await tap(tester, find.text('Products'));
    await waitFor(tester, find.text('Add product'));
    await tap(tester, find.text('Enquiries'));
    session.logout();
    await tester.pump(const Duration(seconds: 2));
  });

  // Needs the local server started without email keys, so the code is shown on screen.
  testWidgets('registering as a dealer leads to the shop form', (tester) async {
    await app.main();
    await waitFor(tester, find.text('Shop by Category'));
    if (session.user != null) session.logout();
    await tester.pump(const Duration(seconds: 1));
    await tap(tester, find.text('Profile'));
    await tap(tester, find.widgetWithText(FilledButton, 'Sign in'));
    await tap(tester, find.text('New here? Create an account'));
    await tap(tester, find.text('Dealer'));
    Finder field(String label) => find.widgetWithText(TextFormField, label);
    await tester.enterText(field('Full name'), 'New Dealer');
    await tester.enterText(field('Email'), 'd${DateTime.now().millisecondsSinceEpoch}@example.com');
    await tester.enterText(field('Password'), 'password123'); // throwaway local account
    await tap(tester, find.text('Send code'));
    await waitFor(tester, find.textContaining('Your code is'));
    final message = tester.widget<Text>(find.textContaining('Your code is')).data!;
    await tester.enterText(find.byType(TextFormField).last, RegExp(r'\d{6}').firstMatch(message)![0]!);
    await tap(tester, find.text('Verify'));

    Finder input(String label) => find.widgetWithText(TextField, label);
    await waitFor(tester, input('Showroom name'));
    for (final (label, value) in [
      ('Showroom name', 'Test Showroom'), ('Street and area', '5 Road'), ('Showroom mobile number', '9876543211'),
      ('GSTIN', '36ABCDE1234F1Z5'), ('PAN', 'ABCDE1234F'), ('Bank account holder', 'Owner'),
      ('Bank account number', '123456789012'), ('IFSC code', 'HDFC0001234'), // made-up test values
    ]) {
      await tester.ensureVisible(input(label));
      await tester.enterText(input(label), value);
    }
    await tap(tester, find.text('Submit application'));
    await waitFor(tester, find.textContaining('Application received'));
    expect(session.role, Role.customer); // not a dealer until an admin approves
    await tester.pageBack();
    await waitFor(tester, find.text('Application pending'));
    session.logout();
    await tester.pump(const Duration(seconds: 2));
  });
}

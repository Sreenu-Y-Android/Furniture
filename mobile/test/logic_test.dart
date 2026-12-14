import 'package:flutter_test/flutter_test.dart';
import 'package:furniturehub/api.dart';
import 'package:furniturehub/session.dart';

void main() {
  test('rupees use Indian digit grouping', () {
    expect(inr(999), '₹999');
    expect(inr(28999), '₹28,999');
    expect(inr(1234567), '₹12,34,567');
  });

  test('images resolve to the right host', () {
    expect(imageUrl('/img/bed.jpg'), '$webBase/img/bed.jpg');
    expect(imageUrl('/api/images/abc'), endsWith('.onrender.com/api/images/abc'));
  });

  test('role follows the account', () {
    final s = Session();
    expect(s.role, Role.guest);
    s.user = {'role': 'customer', 'dealer': null};
    expect(s.role, Role.customer);
    s.user = {'role': 'customer', 'dealer': {'status': 'pending'}};
    expect(s.role, Role.customer);
    s.user = {'role': 'customer', 'dealer': {'status': 'approved'}};
    expect(s.role, Role.dealer);
    s.user = {'role': 'admin'};
    expect(s.role, Role.admin);
  });
}

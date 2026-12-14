import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';

enum Role { guest, customer, dealer, admin }

class City {
  const City(this.name, this.state, this.lat, this.lng);
  final String name, state;
  final double lat, lng;
}

const cities = [
  City('Hyderabad', 'Telangana', 17.385, 78.4867),
  City('Warangal', 'Telangana', 17.9689, 79.5941),
  City('Karimnagar', 'Telangana', 18.4386, 79.1288),
  City('Vijayawada', 'Andhra Pradesh', 16.5062, 80.648),
  City('Visakhapatnam', 'Andhra Pradesh', 17.6868, 83.2185),
  City('Guntur', 'Andhra Pradesh', 16.3067, 80.4365),
  City('Tirupati', 'Andhra Pradesh', 13.6288, 79.4192),
];

/// Who is signed in, plus what is kept on this phone.
class Session extends ChangeNotifier {
  Map<String, dynamic>? user;
  City city = cities.first;
  bool dark = false;
  final Map<String, int> cart = {};
  final Set<String> wishlist = {};
  late SharedPreferences _prefs;

  /// A dealer counts as one only once approved, the same rule as the website.
  Role get role {
    if (user == null) return Role.guest;
    if (user!['role'] == 'admin') return Role.admin;
    if (user!['dealer']?['status'] == 'approved') return Role.dealer;
    return Role.customer;
  }

  int get cartCount => cart.values.fold(0, (a, b) => a + b);

  Future<void> load() async {
    _prefs = await SharedPreferences.getInstance();
    city = cities.firstWhere((c) => c.name == _prefs.getString('city'), orElse: () => cities.first);
    dark = _prefs.getBool('dark') ?? false;
    final saved = jsonDecode(_prefs.getString('cart') ?? '{}') as Map;
    saved.forEach((k, v) => cart['$k'] = v as int);
    wishlist.addAll(_prefs.getStringList('wishlist') ?? []);
    Api.token = _prefs.getString('token');
    Api.onSignedOut = logout;
    final me = _prefs.getString('user');
    if (Api.token != null && me != null) user = jsonDecode(me) as Map<String, dynamic>;
    if (Api.token != null) refresh();
  }

  Future<void> refresh() async {
    try {
      _setUser(await Api.get('/auth/me') as Map<String, dynamic>);
    } on ApiException {
      // Offline: keep the saved user. A 401 has already signed out.
    }
  }

  void _setUser(Map<String, dynamic> me) {
    user = me;
    _prefs.setString('user', jsonEncode(me));
    notifyListeners();
  }

  Future<void> login(Map<String, dynamic> result) async {
    Api.token = result['token'] as String;
    await _prefs.setString('token', Api.token!);
    final me = result['user'] as Map<String, dynamic>;
    wishlist.addAll((me['wishlist'] as List).cast<String>());
    _setUser(me);
    _saveWishlist();
  }

  void logout() {
    Api.token = null;
    user = null;
    wishlist.clear();
    cart.clear();
    for (final key in ['token', 'user', 'wishlist', 'cart']) {
      _prefs.remove(key);
    }
    notifyListeners();
  }

  void setCity(City value) {
    city = value;
    _prefs.setString('city', value.name);
    notifyListeners();
  }

  void setDark(bool value) {
    dark = value;
    _prefs.setBool('dark', value);
    notifyListeners();
  }

  void setQty(String id, int qty) {
    if (qty < 1) {
      cart.remove(id);
    } else {
      cart[id] = qty > 20 ? 20 : qty;
    }
    _prefs.setString('cart', jsonEncode(cart));
    notifyListeners();
  }

  void clearCart() {
    cart.clear();
    _prefs.remove('cart');
    notifyListeners();
  }

  void toggleWish(String id) {
    wishlist.contains(id) ? wishlist.remove(id) : wishlist.add(id);
    _saveWishlist();
    notifyListeners();
  }

  void _saveWishlist() {
    _prefs.setStringList('wishlist', wishlist.toList());
    if (user != null) Api.put('/wishlist', {'ids': wishlist.toList()}).catchError((_) => null);
  }
}

final session = Session();

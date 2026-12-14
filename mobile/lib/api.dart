import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;

// Point at a local server with: --dart-define=API_BASE=http://10.0.2.2:5050/api
const apiBase = String.fromEnvironment('API_BASE', defaultValue: 'https://furniturehub-api.onrender.com/api');
// Catalogue photos under /img/ are served by the website.
const webBase = String.fromEnvironment('WEB_BASE', defaultValue: 'https://furniture-peach-theta.vercel.app');

String imageUrl(String? path) {
  if (path == null || path.isEmpty) return '$webBase/img/sofa.jpg';
  if (path.startsWith('http')) return path;
  if (path.startsWith('/api/')) return '${apiBase.substring(0, apiBase.length - 4)}$path';
  return '$webBase$path';
}

/// Indian digit grouping: 1234567 -> ₹12,34,567
String inr(dynamic value) {
  final n = (value as num? ?? 0).round();
  var s = n.abs().toString();
  if (s.length > 3) {
    var head = s.substring(0, s.length - 3);
    final parts = <String>[];
    while (head.length > 2) {
      parts.insert(0, head.substring(head.length - 2));
      head = head.substring(0, head.length - 2);
    }
    parts.insert(0, head);
    s = '${parts.join(',')},${s.substring(s.length - 3)}';
  }
  return '${n < 0 ? '-' : ''}₹$s';
}

class ApiException implements Exception {
  ApiException(this.message, [this.status = 0]);
  final String message;
  final int status;
  @override
  String toString() => message;
}

class Api {
  static String? token;
  static void Function()? onSignedOut;

  static Future<dynamic> get(String path) => _send('GET', path);
  static Future<dynamic> post(String path, [Object? body]) => _send('POST', path, body: body);
  static Future<dynamic> put(String path, Object body) => _send('PUT', path, body: body);
  static Future<dynamic> delete(String path, [Object? body]) => _send('DELETE', path, body: body);

  static Future<String> upload(Uint8List bytes) async {
    final png = bytes.length > 4 && bytes[0] == 0x89 && bytes[1] == 0x50;
    final data = await _send('POST', '/images', raw: bytes, type: png ? 'image/png' : 'image/jpeg');
    return data['url'] as String;
  }

  static Future<dynamic> _send(String method, String path, {Object? body, Uint8List? raw, String? type}) async {
    final request = http.Request(method, Uri.parse('$apiBase$path'));
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    if (raw != null) {
      request.headers['Content-Type'] = type!;
      request.bodyBytes = raw;
    } else if (body != null) {
      request.headers['Content-Type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    http.Response response;
    try {
      // The free server can take about a minute to wake up.
      response = await http.Response.fromStream(await request.send().timeout(const Duration(seconds: 75)));
    } catch (_) {
      throw ApiException('Cannot reach the server. Check your internet and try again.');
    }
    dynamic data;
    try {
      data = jsonDecode(utf8.decode(response.bodyBytes));
    } catch (_) {
      data = null;
    }
    if (response.statusCode >= 400) {
      if (response.statusCode == 401 && token != null) onSignedOut?.call();
      throw ApiException(data is Map ? '${data['error']}' : 'Something went wrong', response.statusCode);
    }
    return data;
  }
}

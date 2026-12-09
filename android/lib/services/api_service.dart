import 'dart:convert';
import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

class ApiService {
  ApiService({http.Client? client, FlutterSecureStorage? storage})
      : _client = client ?? http.Client(),
        _storage = storage ?? const FlutterSecureStorage();

  static const _baseUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'http://10.0.2.2:8000/api',
  );
  static const _accessKey = 'ethio_home_access';
  final http.Client _client;
  final FlutterSecureStorage _storage;

  Future<String?> get accessToken => _storage.read(key: _accessKey);

  Future<void> saveTokens(Map<String, dynamic> data) async {
    await _storage.write(key: _accessKey, value: data['access'] as String);
    await _storage.write(key: 'ethio_home_refresh', value: data['refresh'] as String);
  }

  Future<void> signOut() async {
    await _storage.delete(key: _accessKey);
    await _storage.delete(key: 'ethio_home_refresh');
  }

  Future<Map<String, String>> _headers({bool json = true}) async {
    final token = await accessToken;
    return {
      if (json) 'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
  }

  Uri _uri(String path) => Uri.parse('$_baseUrl$path');

  Future<dynamic> get(String path) async {
    return _decode(await _send((headers) => _client.get(_uri(path), headers: headers)));
  }

  Future<dynamic> post(String path, Map<String, dynamic> data) async {
    return _decode(await _send((headers) => _client.post(
      _uri(path), headers: headers, body: jsonEncode(data),
    )));
  }

  Future<dynamic> patch(String path, Map<String, dynamic> data) async {
    return _decode(await _send((headers) => _client.patch(
      _uri(path), headers: headers, body: jsonEncode(data),
    )));
  }

  Future<dynamic> delete(String path) async {
    final response = await _send((headers) => _client.delete(_uri(path), headers: headers));
    if (response.statusCode < 200 || response.statusCode >= 300) return _decode(response);
    return null;
  }

  Future<http.Response> _send(
    Future<http.Response> Function(Map<String, String> headers) send, {
    bool retry = true,
  }) async {
    final response = await send(await _headers());
    if (response.statusCode != 401 || !retry) return response;
    final refresh = await _storage.read(key: 'ethio_home_refresh');
    if (refresh == null) return response;
    final refreshResponse = await _client.post(
      _uri('/auth/token/refresh/'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'refresh': refresh}),
    );
    if (refreshResponse.statusCode < 200 || refreshResponse.statusCode >= 300) {
      await signOut();
      return response;
    }
    final tokens = jsonDecode(refreshResponse.body) as Map<String, dynamic>;
    await _storage.write(key: _accessKey, value: tokens['access'] as String);
    final rotatedRefresh = tokens['refresh'];
    if (rotatedRefresh is String) {
      await _storage.write(key: 'ethio_home_refresh', value: rotatedRefresh);
    }
    return _send(send, retry: false);
  }

  Future<dynamic> _decode(http.Response response) async {
    final dynamic body = response.body.isEmpty ? null : jsonDecode(response.body);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final detail = body is Map ? body['detail'] : null;
      throw ApiException(detail?.toString() ?? 'Request failed (${response.statusCode})');
    }
    return body;
  }

  Future<Map<String, dynamic>> signIn(String username, String password) async {
    final result = await post('/auth/token/', {
      'username': username,
      'password': password,
    }) as Map<String, dynamic>;
    await saveTokens(result);
    return result;
  }

  Future<Map<String, dynamic>> register(Map<String, dynamic> values) async {
    return await post('/auth/register/', values) as Map<String, dynamic>;
  }

  Future<List<Map<String, dynamic>>> list(String path) async {
    final result = await get(path);
    final values = result is Map ? result['results'] : result;
    if (values is! List) return [];
    return values.cast<Map<String, dynamic>>();
  }

  Future<dynamic> uploadPropertyImage(int propertyId, File file) async {
    final request = http.MultipartRequest(
      'POST',
      _uri('/properties/$propertyId/images/'),
    );
    final token = await accessToken;
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    request.files.add(await http.MultipartFile.fromPath('image', file.path));
    final streamed = await _client.send(request);
    final response = await http.Response.fromStream(streamed);
    return _decode(response);
  }
}

class ApiException implements Exception {
  const ApiException(this.message);
  final String message;

  @override
  String toString() => message;
}

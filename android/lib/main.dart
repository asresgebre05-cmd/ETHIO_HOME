import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import 'l10n.dart';
import 'services/api_service.dart';

void main() => runApp(const EthioHomeApp());

class EthioHomeApp extends StatefulWidget {
  const EthioHomeApp({super.key});

  @override
  State<EthioHomeApp> createState() => _EthioHomeAppState();
}

class _EthioHomeAppState extends State<EthioHomeApp> {
  final _api = ApiService();
  String _language = 'en';

  @override
  void initState() {
    super.initState();
    SharedPreferences.getInstance().then((prefs) {
      if (mounted) setState(() => _language = prefs.getString('language') ?? 'en');
    });
  }

  String tr(String key) => translate(_language, key);

  Future<void> _changeLanguage(String language) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('language', language);
    if (mounted) setState(() => _language = language);
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'ETHIO HOME',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xff163b32)),
        useMaterial3: true,
        inputDecorationTheme: const InputDecorationTheme(border: OutlineInputBorder()),
      ),
      home: MarketplaceHome(
        api: _api,
        tr: tr,
        language: _language,
        onLanguageChanged: _changeLanguage,
      ),
    );
  }
}

class MarketplaceHome extends StatefulWidget {
  const MarketplaceHome({
    required this.api,
    required this.tr,
    required this.language,
    required this.onLanguageChanged,
    super.key,
  });

  final ApiService api;
  final String Function(String) tr;
  final String language;
  final ValueChanged<String> onLanguageChanged;

  @override
  State<MarketplaceHome> createState() => _MarketplaceHomeState();
}

class _MarketplaceHomeState extends State<MarketplaceHome> {
  int _tab = 0;
  final _search = TextEditingController();
  List<Map<String, dynamic>> _properties = [];
  List<Map<String, dynamic>> _favorites = [];
  List<Map<String, dynamic>> _notifications = [];
  String _listingType = '';
  String? _error;
  bool _loading = false;
  Map<String, dynamic>? _profile;

  @override
  void initState() {
    super.initState();
    _loadHomes();
    widget.api.accessToken.then((token) { if (token != null) _loadPrivateData(); });
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _loadHomes() async {
    setState(() { _loading = true; _error = null; });
    try {
      final query = Uri.encodeQueryComponent(_search.text.trim());
      final type = _listingType.isEmpty ? '' : '&listing_type=$_listingType';
      final homes = await widget.api.list('/properties/?search=$query$type');
      if (mounted) setState(() => _properties = homes);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadPrivateData() async {
    try {
      final data = await Future.wait([
        widget.api.list('/favorites/'),
        widget.api.list('/notifications/'),
        widget.api.get('/profile/'),
      ]);
      if (!mounted) return;
      setState(() {
        _favorites = (data[0] as List<Map<String, dynamic>>);
        _notifications = (data[1] as List<Map<String, dynamic>>);
        _profile = data[2] as Map<String, dynamic>;
      });
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    }
  }

  Future<void> _showAuth() async {
    final username = TextEditingController();
    final password = TextEditingController();
    final email = TextEditingController();
    String? error;
    var registering = false;
    var role = 'renter';
    final accepted = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(builder: (context, update) =>
        AlertDialog(
          title: Text(widget.tr('signin')),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            if (registering) TextField(controller: email, decoration: InputDecoration(labelText: widget.tr('email'))),
            if (registering) DropdownButtonFormField<String>(
              value: role,
              decoration: InputDecoration(labelText: widget.tr('role')),
              items: [
                DropdownMenuItem(value: 'renter', child: Text(widget.tr('renter'))),
                DropdownMenuItem(value: 'owner', child: Text(widget.tr('owner'))),
              ],
              onChanged: (value) => update(() => role = value ?? 'renter'),
            ),
            TextField(controller: username, decoration: InputDecoration(labelText: widget.tr('username'))),
            TextField(controller: password, obscureText: true, decoration: InputDecoration(labelText: widget.tr('password'))),
            if (error != null) Text(error!, style: const TextStyle(color: Colors.red)),
          ]),
          actions: [
            TextButton(
              onPressed: () => update(() => registering = !registering),
              child: Text(widget.tr(registering ? 'signin' : 'register')),
            ),
            TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: Text(widget.tr('cancel'))),
            FilledButton(onPressed: () async {
              try {
                if (registering) {
                  await widget.api.register({
                    'username': username.text,
                    'email': email.text,
                    'password': password.text,
                    'role': role,
                    'preferred_language': widget.language,
                  });
                }
                await widget.api.signIn(username.text, password.text);
                if (dialogContext.mounted) Navigator.pop(dialogContext, true);
              } catch (reason) { update(() => error = reason.toString()); }
            }, child: Text(widget.tr(registering ? 'register' : 'signin'))),
          ],
        )),
    );
    username.dispose();
    password.dispose();
    email.dispose();
    if (accepted == true) await _loadPrivateData();
  }

  Future<void> _toggleFavorite(Map<String, dynamic> property) async {
    if (await widget.api.accessToken == null) { await _showAuth(); }
    try {
      final propertyId = property['id'];
      final saved = _favorites.where((favorite) => favorite['property'] == propertyId).toList();
      if (saved.isEmpty) {
        await widget.api.post('/favorites/', {'property': propertyId});
      } else {
        await widget.api.delete('/favorites/${saved.first['id']}/');
      }
      await _loadPrivateData();
      if (mounted) setState(() {});
    } catch (error) { if (mounted) setState(() => _error = error.toString()); }
  }

  Future<void> _showDetails(Map<String, dynamic> property) async {
    await Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (context) => PropertyDetailScreen(
        property: property, api: widget.api, tr: widget.tr,
        onFavorite: () => _toggleFavorite(property),
      ),
    ));
  }

  Future<void> _newListing() async {
    if (await widget.api.accessToken == null) { await _showAuth(); }
    if (await widget.api.accessToken == null || !mounted) return;
    await Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (context) => ListingDraftScreen(api: widget.api, tr: widget.tr, onSubmitted: _loadHomes),
    ));
  }

  @override
  Widget build(BuildContext context) {
    final views = [
      _homeTab(),
      _favoritesTab(),
      _accountTab(),
      _notificationsTab(),
    ];
    return Scaffold(
      appBar: AppBar(
        title: const Text('ETHIO HOME', style: TextStyle(fontWeight: FontWeight.bold)),
        actions: [
          PopupMenuButton<String>(
            tooltip: widget.tr('language'),
            onSelected: widget.onLanguageChanged,
            itemBuilder: (context) => const [
              PopupMenuItem(value: 'en', child: Text('English')),
              PopupMenuItem(value: 'am', child: Text('አማርኛ')),
            ],
            child: Padding(padding: const EdgeInsets.all(14), child: Text(widget.language == 'en' ? 'EN' : 'አማ')),
          ),
        ],
      ),
      body: SafeArea(child: views[_tab]),
      floatingActionButton: _tab == 0 ? FloatingActionButton.extended(
        onPressed: _newListing,
        icon: const Icon(Icons.add_home_outlined),
        label: Text(widget.tr('add')),
      ) : null,
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (index) {
          setState(() => _tab = index);
          if (index != 0 && _profile == null) _loadPrivateData();
        },
        destinations: [
          NavigationDestination(icon: const Icon(Icons.search), label: widget.tr('home')),
          NavigationDestination(icon: const Icon(Icons.favorite_border), label: widget.tr('favorites')),
          NavigationDestination(icon: const Icon(Icons.person_outline), label: widget.tr('dashboard')),
          NavigationDestination(icon: const Icon(Icons.notifications_none), label: widget.tr('notifications')),
        ],
      ),
    );
  }

  Widget _homeTab() => Column(children: [
    Padding(padding: const EdgeInsets.fromLTRB(16, 16, 16, 8), child: TextField(
      controller: _search,
      textInputAction: TextInputAction.search,
      onSubmitted: (_) => _loadHomes(),
      decoration: InputDecoration(
        hintText: widget.tr('search'), prefixIcon: const Icon(Icons.search),
        suffixIcon: IconButton(onPressed: _loadHomes, icon: const Icon(Icons.arrow_forward)),
      ),
    )),
    Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: DropdownButtonFormField<String>(
        value: _listingType,
        decoration: InputDecoration(labelText: widget.tr('rent')),
        items: [
          DropdownMenuItem(value: '', child: Text(widget.tr('home'))),
          DropdownMenuItem(value: 'rent', child: Text(widget.tr('rent'))),
          DropdownMenuItem(value: 'sale', child: Text(widget.tr('sale'))),
        ],
        onChanged: (value) { setState(() => _listingType = value ?? ''); _loadHomes(); },
      ),
    ),
    if (_error != null) Padding(padding: const EdgeInsets.all(12), child: Text(_error!, style: const TextStyle(color: Colors.red))),
    if (_loading) const LinearProgressIndicator(),
    Expanded(child: _properties.isEmpty
      ? Center(child: Text(_error ?? widget.tr('empty')))
      : RefreshIndicator(onRefresh: _loadHomes, child: ListView.builder(
        padding: const EdgeInsets.fromLTRB(12, 4, 12, 90),
        itemCount: _properties.length,
        itemBuilder: (context, index) {
          final property = _properties[index];
          final imageUrl = (property['images'] as List?)?.isNotEmpty == true
              ? property['images'][0]['image'] as String? : null;
          final isSaved = _favorites.any((favorite) => favorite['property'] == property['id']);
          return Card(
            clipBehavior: Clip.antiAlias,
            margin: const EdgeInsets.only(bottom: 14),
            child: InkWell(onTap: () => _showDetails(property), child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (imageUrl != null) Image.network(imageUrl, height: 190, width: double.infinity, fit: BoxFit.cover,
                  errorBuilder: (_context, _error, _stackTrace) => const SizedBox(height: 130, child: Icon(Icons.home_outlined, size: 60)))
                else const SizedBox(height: 120, child: Center(child: Icon(Icons.home_outlined, size: 56))),
                ListTile(
                  title: Text(property['title']?.toString() ?? '', maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text('${property['location']?['city'] ?? ''}, ${property['location']?['region'] ?? ''}'),
                  trailing: IconButton(
                    onPressed: () => _toggleFavorite(property),
                    icon: Icon(isSaved ? Icons.favorite : Icons.favorite_border, color: isSaved ? Colors.red : null),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
                  child: Text('${property['price_etb']} ETB · ${property['listing_type'] == 'rent' ? widget.tr('rent') : widget.tr('sale')}',
                    style: const TextStyle(fontWeight: FontWeight.w700)),
                ),
              ],
            )),
          );
        },
      )),
    ),
  ]);

  Widget _favoritesTab() {
    if (_profile == null) return Center(child: FilledButton(onPressed: _showAuth, child: Text(widget.tr('signin'))));
    return ListView(children: _favorites.map((favorite) => ListTile(
      leading: const Icon(Icons.favorite, color: Colors.red),
      title: Text('Property #${favorite['property']}'),
      onTap: () async {
        try { final property = await widget.api.get('/properties/${favorite['property']}/') as Map<String, dynamic>; await _showDetails(property); }
        catch (error) { setState(() => _error = error.toString()); }
      },
    )).toList());
  }

  Widget _accountTab() {
    if (_profile == null) return Center(child: FilledButton(onPressed: _showAuth, child: Text(widget.tr('signin'))));
    return ListView(padding: const EdgeInsets.all(20), children: [
      CircleAvatar(radius: 34, child: Text((_profile?['username'] as String? ?? 'U').substring(0, 1).toUpperCase())),
      const SizedBox(height: 12),
      Center(child: Text(_profile?['username']?.toString() ?? '', style: Theme.of(context).textTheme.titleLarge)),
      Center(child: Text(_profile?['role']?.toString() ?? '')),
      const SizedBox(height: 25),
      ListTile(leading: const Icon(Icons.home_work_outlined), title: Text(widget.tr('add')), onTap: _newListing),
      ListTile(leading: const Icon(Icons.event_outlined), title: Text(widget.tr('viewings')), onTap: _showViewingRequests),
      ListTile(leading: const Icon(Icons.logout), title: Text(widget.tr('logout')), onTap: () async {
        await widget.api.signOut();
        if (mounted) setState(() { _profile = null; _favorites.clear(); _notifications.clear(); _tab = 0; });
      }),
    ]);
  }

  Future<void> _showViewingRequests() async {
    try {
      final viewings = await widget.api.list('/viewings/');
      if (!mounted) return;
      await showModalBottomSheet<void>(context: context, builder: (context) => ListView(
        padding: const EdgeInsets.all(20),
        children: [Text(widget.tr('viewings'), style: Theme.of(context).textTheme.titleLarge),
          ...viewings.map((item) => ListTile(title: Text('Property #${item['property']}'), subtitle: Text('${item['status']} · ${item['requested_at']}')))],
      ));
    } catch (error) { setState(() => _error = error.toString()); }
  }

  Widget _notificationsTab() {
    if (_profile == null) return Center(child: FilledButton(onPressed: _showAuth, child: Text(widget.tr('signin'))));
    return ListView(children: _notifications.map((item) => ListTile(
      leading: Icon(item['is_read'] == true ? Icons.notifications_none : Icons.notifications_active),
      title: Text(item['title']?.toString() ?? ''),
      subtitle: Text(item['message']?.toString() ?? ''),
      onTap: () async {
        await widget.api.patch('/notifications/${item['id']}/', {'is_read': true});
        await _loadPrivateData();
      },
    )).toList());
  }
}

class PropertyDetailScreen extends StatelessWidget {
  const PropertyDetailScreen({required this.property, required this.api, required this.tr, required this.onFavorite, super.key});

  final Map<String, dynamic> property;
  final ApiService api;
  final String Function(String) tr;
  final VoidCallback onFavorite;

  Future<void> _requestViewing(BuildContext context) async {
    if (await api.accessToken == null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(tr('signin'))));
      return;
    }
    final initial = DateTime.now().add(const Duration(days: 1));
    final date = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 180)),
    );
    if (date == null || !context.mounted) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(initial));
    if (time == null || !context.mounted) return;
    final requestedAt = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    try {
      await api.post('/viewings/', {
        'property': property['id'],
        'requested_at': requestedAt.toIso8601String(),
        'message': '',
      });
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(tr('request'))));
    } catch (error) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }

  Future<void> _reportListing(BuildContext context) async {
    if (await api.accessToken == null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(tr('signin'))));
      return;
    }
    final details = TextEditingController();
    var reason = 'fraud';
    final submit = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(builder: (context, update) =>
        AlertDialog(
          title: Text(tr('report')),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            DropdownButtonFormField<String>(
              value: reason,
              items: ['misleading', 'fraud', 'duplicate', 'other']
                .map((item) => DropdownMenuItem(value: item, child: Text(tr(item)))).toList(),
              onChanged: (value) => update(() => reason = value ?? 'fraud'),
            ),
            TextField(controller: details, minLines: 2, maxLines: 4, decoration: InputDecoration(labelText: tr('reportDetails'))),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: Text(tr('cancel'))),
            FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: Text(tr('sendReport'))),
          ],
        )),
    );
    if (submit != true || !context.mounted) { details.dispose(); return; }
    try {
      await api.post('/reports/', {
        'property': property['id'],
        'reason': reason,
        'details': details.text,
      });
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(tr('sendReport'))));
    } catch (error) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally { details.dispose(); }
  }

  @override
  Widget build(BuildContext context) {
    final latitude = double.tryParse(property['latitude']?.toString() ?? '');
    final longitude = double.tryParse(property['longitude']?.toString() ?? '');
    final location = property['location'] as Map<String, dynamic>? ?? {};
    final images = property['images'] as List? ?? [];
    return Scaffold(
      appBar: AppBar(title: Text(property['title']?.toString() ?? '')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (images.isNotEmpty) SizedBox(height: 230, child: PageView(children: images.map((image) =>
          Image.network(image['image'].toString(), fit: BoxFit.cover,
            errorBuilder: (_context, _error, _stackTrace) => const Icon(Icons.home_outlined, size: 60))).toList()))
        else const SizedBox(height: 140, child: Center(child: Icon(Icons.home_outlined, size: 60))),
        const SizedBox(height: 16),
        Text('${property['price_etb']} ETB', style: Theme.of(context).textTheme.headlineSmall),
        Text('${location['neighborhood'] ?? ''}, ${location['city'] ?? ''}, ${location['region'] ?? ''}'),
        const SizedBox(height: 12),
        Text('${property['bedrooms']} bedrooms · ${property['bathrooms']} bathrooms'),
        const SizedBox(height: 16),
        Text(property['description']?.toString() ?? ''),
        if (latitude != null && longitude != null) SizedBox(
          height: 230,
          child: FlutterMap(
            options: MapOptions(initialCenter: LatLng(latitude, longitude), initialZoom: 14),
            children: [
              TileLayer(
                urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'org.ethiohome.app',
              ),
              MarkerLayer(markers: [Marker(point: LatLng(latitude, longitude), child: const Icon(Icons.location_pin, color: Colors.red, size: 40))]),
              RichAttributionWidget(
                attributions: const [TextSourceAttribution('© OpenStreetMap contributors')],
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        OutlinedButton.icon(onPressed: onFavorite, icon: const Icon(Icons.favorite_border), label: Text(tr('favorites'))),
        FilledButton.icon(onPressed: () => _requestViewing(context), icon: const Icon(Icons.event_available), label: Text(tr('request'))),
        TextButton.icon(onPressed: () => _reportListing(context), icon: const Icon(Icons.flag_outlined), label: Text(tr('report'))),
      ]),
    );
  }
}

class ListingDraftScreen extends StatefulWidget {
  const ListingDraftScreen({required this.api, required this.tr, required this.onSubmitted, super.key});
  final ApiService api;
  final String Function(String) tr;
  final Future<void> Function() onSubmitted;

  @override
  State<ListingDraftScreen> createState() => _ListingDraftScreenState();
}

class _ListingDraftScreenState extends State<ListingDraftScreen> {
  final _form = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _city = TextEditingController();
  final _region = TextEditingController();
  final _price = TextEditingController();
  final _picker = ImagePicker();
  XFile? _photo;
  String _listingType = 'rent';
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose(); _description.dispose(); _city.dispose(); _region.dispose(); _price.dispose();
    super.dispose();
  }

  Future<void> _saveOfflineDraft() async {
    final preferences = await SharedPreferences.getInstance();
    final clientId = const Uuid().v4();
    final draft = {
      'title': _title.text,
      'description': _description.text,
      'city': _city.text,
      'region': _region.text,
      'price_etb': _price.text,
      'listing_type': _listingType,
    };
    final drafts = preferences.getStringList('property_drafts') ?? [];
    drafts.add(jsonEncode({'client_id': clientId, 'payload': draft}));
    await preferences.setStringList('property_drafts', drafts);
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(widget.tr('saved'))));
    try {
      await widget.api.post('/sync/', {
        'client_id': clientId,
        'entity_type': 'property_draft',
        'payload': draft,
      });
    } catch (_) {
      // The local draft remains queued for manual retry when connectivity returns.
    }
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() { _busy = true; _error = null; });
    try {
      final locations = await widget.api.list('/locations/');
      final locationMatch = locations.where((location) =>
        location['city'].toString().toLowerCase() == _city.text.trim().toLowerCase() &&
        location['region'].toString().toLowerCase() == _region.text.trim().toLowerCase()).toList();
      final location = locationMatch.isNotEmpty ? locationMatch.first :
        await widget.api.post('/locations/', {'city': _city.text.trim(), 'region': _region.text.trim(), 'neighborhood': ''}) as Map<String, dynamic>;
      final property = await widget.api.post('/properties/', {
        'location_id': location['id'],
        'title': _title.text.trim(),
        'description': _description.text.trim(),
        'kind': 'house',
        'listing_type': _listingType,
        'price_etb': _price.text,
        'bedrooms': 0,
        'bathrooms': 0,
      }) as Map<String, dynamic>;
      if (_photo != null) await widget.api.uploadPropertyImage(property['id'] as int, File(_photo!.path));
      await widget.onSubmitted();
      if (mounted) Navigator.pop(context);
    } catch (error) { setState(() => _error = error.toString()); }
    finally { if (mounted) setState(() => _busy = false); }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(widget.tr('add'))),
    body: Form(key: _form, child: ListView(padding: const EdgeInsets.all(18), children: [
      TextFormField(controller: _title, decoration: InputDecoration(labelText: widget.tr('title')), validator: (value) => value == null || value.trim().isEmpty ? widget.tr('required') : null),
      TextFormField(controller: _description, decoration: InputDecoration(labelText: widget.tr('description')), minLines: 3, maxLines: 5, validator: (value) => value == null || value.trim().length < 20 ? widget.tr('longDescription') : null),
      TextFormField(controller: _region, decoration: InputDecoration(labelText: widget.tr('region')), validator: (value) => value == null || value.isEmpty ? widget.tr('required') : null),
      TextFormField(controller: _city, decoration: InputDecoration(labelText: widget.tr('city')), validator: (value) => value == null || value.isEmpty ? widget.tr('required') : null),
      TextFormField(controller: _price, decoration: InputDecoration(labelText: widget.tr('price')), keyboardType: TextInputType.number, validator: (value) => value == null || double.tryParse(value) == null || double.parse(value) < 0 ? widget.tr('validAmount') : null),
      DropdownButtonFormField<String>(value: _listingType, decoration: InputDecoration(labelText: widget.tr('rent')), items: [
        DropdownMenuItem(value: 'rent', child: Text(widget.tr('rent'))),
        DropdownMenuItem(value: 'sale', child: Text(widget.tr('sale'))),
      ], onChanged: (value) => setState(() => _listingType = value ?? 'rent')),
      const SizedBox(height: 12),
      OutlinedButton.icon(onPressed: () async {
        final image = await _picker.pickImage(source: ImageSource.gallery, imageQuality: 85);
        if (image != null) setState(() => _photo = image);
      }, icon: const Icon(Icons.photo_library_outlined), label: Text(_photo?.name ?? widget.tr('addPhoto'))),
      if (_error != null) Text(_error!, style: const TextStyle(color: Colors.red)),
      const SizedBox(height: 12),
      FilledButton(onPressed: _busy ? null : _submit, child: Text(_busy ? widget.tr('loading') : widget.tr('submit'))),
      TextButton(onPressed: _saveOfflineDraft, child: Text(widget.tr('save'))),
    ])),
  );
}

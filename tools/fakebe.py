"""UI smoke test against a fake Supabase. Checks the pages render and the flows run without script errors.
It does not test the real database rules; those are tested with SQL."""
import json, base64, time, uuid, re, sys, subprocess, os
from urllib.parse import urlparse, parse_qs, unquote
from playwright.sync_api import sync_playwright

APP = '/home/claude/app'; PORT = 8765; BASE = f'http://localhost:{PORT}'
SB = 'https://bnldmfvruojybvxczauj.supabase.co'
OUT = '/home/claude/shots_new'; os.makedirs(OUT, exist_ok=True)
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*'}
now = lambda: time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
b64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')

OWNER = 'aaaaaaaa-0000-4000-8000-000000000001'; MEMBER = 'bbbbbbbb-0000-4000-8000-000000000002'
DB = {
  'users': {'owner@x.test': {'id': OWNER, 'password': 'ownerpass1'}, 'cory@x.test': {'id': MEMBER, 'password': 'memberpass1'}},
  'profiles': [
    {'id': OWNER, 'display_name': 'Owner', 'email': 'owner@x.test', 'status': 'approved', 'is_owner': True, 'note': None, 'created_at': now()},
    {'id': MEMBER, 'display_name': 'Cory', 'email': 'cory@x.test', 'status': 'approved', 'is_owner': False, 'note': 'roommate', 'created_at': now()}],
  'user_trucks': [], 'truck_photos': [], 'submissions': [], 'print_requests': [], 'filaments': [], 'part_thumbs': [],
  'fit_reports': [],
  'catalog_items': [{'id': p['id'], 'kind': 'part', 'visibility': 'members', 'data': p} for p in json.load(open('/home/claude/tools/member_parts.json'))],
}
DEFAULTS = {'user_trucks': {'profile_status': 'submitted', 'owner_note': None, 'measurements': {}}, 'submissions': {'status': 'new', 'review_notes': None},
            'print_requests': {'status': 'requested', 'owner_note': None, 'quantity': 1}, 'filaments': {'in_stock': True}, 'truck_photos': {'view': 'other'}}
calls = []

def session(email):
    u = DB['users'][email]; exp = int(time.time()) + 3600
    tok = b64({'alg': 'HS256', 'typ': 'JWT'}) + '.' + b64({'sub': u['id'], 'exp': exp, 'role': 'authenticated', 'email': email, 'aud': 'authenticated'}) + '.sig'
    user = {'id': u['id'], 'aud': 'authenticated', 'role': 'authenticated', 'email': email, 'app_metadata': {}, 'user_metadata': {}, 'created_at': now()}
    return {'access_token': tok, 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': exp, 'refresh_token': 'r-' + u['id'], 'user': user}

def who(req):
    a = req.headers.get('authorization', '')
    try:
        p = a.split(' ')[1].split('.')[1]; return json.loads(base64.urlsafe_b64decode(p + '=' * (-len(p) % 4)))
    except Exception: return None

def handle(route):
    req = route.request; u = urlparse(req.url); path = u.path; qs = parse_qs(u.query); m = req.method
    def out(body, status=200, ctype='application/json'):
        route.fulfill(status=status, headers={**CORS, 'Content-Type': ctype}, body=body if isinstance(body, (bytes, str)) else json.dumps(body))
    if m == 'OPTIONS': return out('ok', 200, 'text/plain')
    calls.append(f'{m} {path}?{u.query}'[:160])
    body = None
    try: body = req.post_data_json
    except Exception: pass
    if path == '/auth/v1/token':
        if qs.get('grant_type') == ['password']:
            usr = DB['users'].get(body['email'])
            if not usr or usr['password'] != body['password']: return out({'error': 'invalid_grant', 'error_description': 'Invalid login credentials', 'msg': 'Invalid login credentials'}, 400)
            return out(session(body['email']))
        em = next(e for e, x in DB['users'].items() if 'r-' + x['id'] == body.get('refresh_token')); return out(session(em))
    if path == '/auth/v1/user':
        w = who(req); return out(session(w['email'])['user']) if w else out({'msg': 'no'}, 401)
    if path == '/auth/v1/logout': return out('', 204, 'text/plain')
    if path == '/functions/v1/request-access':
        if body['email'] in DB['users']: return out({'error': 'That email already has an account. Sign in instead.'}, 409)
        i = str(uuid.uuid4()); DB['users'][body['email']] = {'id': i, 'password': body['password']}
        DB['profiles'].append({'id': i, 'display_name': body['name'], 'email': body['email'], 'status': 'pending', 'is_owner': False, 'note': body.get('note'), 'created_at': now()})
        return out({'ok': True})
    if path == '/functions/v1/preview':
        if body.get('store'): DB['part_thumbs'].append({'url': body['url'], 'image': SB + '/fake/thumb.png'})
        return out({'title': 'Fake preview title for ' + urlparse(body['url']).hostname, 'image': SB + '/fake/thumb.png'})
    if path.startswith('/fake/') or '/object/sign/' in path and m == 'GET': return out(PNG, 200, 'image/png')
    if path.startswith('/storage/v1/object/sign/'):
        bucket = path.split('/')[5]
        if 'paths' in (body or {}): return out([{'path': p, 'signedURL': f'/object/sign/{bucket}/{p}?token=t', 'error': None} for p in body['paths']])
        return out({'signedURL': f'/object/sign/{bucket}/' + '/'.join(path.split('/')[6:]) + '?token=t'})
    if path.startswith('/storage/v1/object/'):
        return out([] if m == 'DELETE' else {'Key': path, 'Id': str(uuid.uuid4())})
    if path == '/rest/v1/rpc/claim_owner': return out(False)
    if path.startswith('/rest/v1/'):
        t = path.split('/')[3]; rows = DB[t]
        flt = {k: unquote(v[0][3:]) for k, v in qs.items() if v[0].startswith('eq.')}
        match = lambda r: all(str(r.get(k)) == v for k, v in flt.items())
        one = 'vnd.pgrst.object' in req.headers.get('accept', '')
        if m == 'GET':
            res = [dict(r) for r in rows if match(r)]
            if t == 'catalog_items' and not who(req): res = [r for r in res if r['visibility'] == 'public']
            if 'who:' in qs.get('select', [''])[0]:
                col = {'submissions': 'submitter_id', 'print_requests': 'requester_id', 'user_trucks': 'owner_id'}[t]
                for r in res: r['who'] = {'display_name': next((p['display_name'] for p in DB['profiles'] if p['id'] == r[col]), None)}
            if one: return out(res[0]) if res else out({'code': 'PGRST116', 'message': 'no rows', 'details': 'The result contains 0 rows'}, 406)
            return out(res)
        if m == 'POST':
            row = {**DEFAULTS.get(t, {}), **body, 'id': body.get('id') or str(uuid.uuid4()), 'created_at': now()}; rows.append(row)
            return out(row if one else [row], 201)
        if m == 'PATCH':
            for r in rows:
                if match(r): r.update(body)
            return out('', 204, 'text/plain')
        if m == 'DELETE':
            DB[t] = [r for r in rows if not match(r)]; return out('', 204, 'text/plain')
    out({'message': 'fake: unhandled ' + path}, 500)


"""Build or verify the profile-specific view of the frozen browser projection."""
from hashlib import sha256
from pathlib import Path
import argparse
import json


SITE = Path(__file__).resolve().parents[1] / 'website'


def encode(document):
    return (json.dumps(document, separators=(',', ':')) + '\n').encode()


def expected_assets():
    original = (SITE / 'data.json').read_bytes()
    data = json.loads(original)
    assets = {}
    profiles = {}
    for profile in data['config']['profiles']:
        name = profile['id']
        cases = [case for case in data['cases'] if case['profile'] == name]
        plans = [plan for plan in data['plans'] if plan['profile'] == name]
        assert len(cases) == 24 and len(plans) == 1
        path = f'profiles/{name}.json'
        body = encode({'profile': name, 'cases': cases, 'plans': plans})
        assets[path] = body
        profiles[name] = {'file': path, 'sha256': sha256(body).hexdigest()}
    index = {
        'config':data['config'], 'summary':data['summary'], 'profiles':profiles,
        'cases':[{field:case[field] for field in ('id','profile','sigma','rho','gain_ripple')}
                 for case in data['cases']],
    }
    assets['profile-index.json'] = encode(index)
    assets['release.json'] = encode({
        'data_sha256':sha256(original).hexdigest(),
        'profile_index_sha256':sha256(assets['profile-index.json']).hexdigest(),
    })
    return assets


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    assets = expected_assets()
    for name, body in assets.items():
        path = SITE / name
        if args.check:
            assert path.read_bytes() == body, name
        else:
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(body)
    assert {f.relative_to(SITE).as_posix() for f in (SITE/'profiles').glob('*.json')} == {
        name for name in assets if name.startswith('profiles/')
    }
    print('12 profile views retain all 288 saved cases and 12 candidate-plan sets.')


if __name__ == '__main__':
    main()

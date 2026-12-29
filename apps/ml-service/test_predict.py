import sys
sys.path.insert(0, '.')
from models.crime_forecast.predict import predict_risk, get_hotspots

# Test predict_risk
r = predict_risk('Karachi', '2025-06-20', 'Night')
assert isinstance(r['risk_score'], float), 'risk_score must be float'
assert 0 <= r['risk_score'] <= 1, 'risk_score out of range'
assert r['risk_level'] in ['Low', 'Medium', 'High', 'Critical'], 'invalid risk_level'
assert isinstance(r['confidence'], float), 'confidence must be float'
assert len(r['crime_type_probabilities']) == 8, 'must have 8 crime types'
print("predict_risk: PASS")
print("  risk_score:", r['risk_score'], "risk_level:", r['risk_level'])

# Test get_hotspots
h = get_hotspots()
assert len(h) == 10, f"FAIL: get_hotspots returned {len(h)}, expected 10"
required_keys = {'district', 'risk_score', 'latitude', 'longitude', 'dominant_crime_type'}
for spot in h:
    missing = required_keys - set(spot.keys())
    assert not missing, f'Missing keys: {missing}'
print("get_hotspots count:", len(h), "PASS")
for spot in h:
    print(" ", spot['district'], spot['risk_score'])

print("ALL TESTS PASSED")

import unittest
import json
from src.api.flask_app import app

class TestModule3API(unittest.TestCase):
    def setUp(self):
        self.app = app.test_client()
        self.app.testing = True

    def test_index_route(self):
        response = self.app.get('/')
        data = json.loads(response.get_data(as_text=True))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(data['status'], 'active')

    def test_unauthorized_trends(self):
        response = self.app.get('/trends')
        self.assertEqual(response.status_code, 401)

if __name__ == '__main__':
    unittest.main()

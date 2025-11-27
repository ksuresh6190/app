import requests
import sys
import json
from datetime import datetime

class MaffinsAITester:
    def __init__(self, base_url="https://maffins-brain.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []
        self.conversation_id = None

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            status = "✅ PASS"
        else:
            status = "❌ FAIL"
        
        result = {
            "test": name,
            "status": status,
            "success": success,
            "details": details
        }
        self.test_results.append(result)
        print(f"{status} - {name}: {details}")

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}" if endpoint else self.api_url
        if headers is None:
            headers = {'Content-Type': 'application/json'}

        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=10)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers, timeout=10)

            success = response.status_code == expected_status
            details = f"Status: {response.status_code}"
            
            if success and response.content:
                try:
                    json_response = response.json()
                    details += f", Response: {json.dumps(json_response, indent=2)[:200]}..."
                except:
                    details += f", Response: {response.text[:100]}..."
            elif not success:
                details += f", Expected: {expected_status}, Error: {response.text[:200]}"

            self.log_test(name, success, details)
            return success, response.json() if success and response.content else {}

        except Exception as e:
            self.log_test(name, False, f"Exception: {str(e)}")
            return False, {}

    def test_root_endpoint(self):
        """Test root API endpoint"""
        return self.run_test("Root API Endpoint", "GET", "", 200)

    def test_create_conversation(self):
        """Test creating a new conversation"""
        success, response = self.run_test(
            "Create Conversation",
            "POST",
            "conversations",
            200,
            data={"title": "Test Chat"}
        )
        if success and 'id' in response:
            self.conversation_id = response['id']
            return True
        return False

    def test_get_conversations(self):
        """Test getting all conversations"""
        return self.run_test("Get All Conversations", "GET", "conversations", 200)

    def test_get_messages(self):
        """Test getting messages for a conversation"""
        if not self.conversation_id:
            self.log_test("Get Messages", False, "No conversation ID available")
            return False
        
        return self.run_test(
            "Get Messages",
            "GET",
            f"conversations/{self.conversation_id}/messages",
            200
        )

    def test_chat_openai(self):
        """Test chat with OpenAI model"""
        if not self.conversation_id:
            self.log_test("Chat OpenAI", False, "No conversation ID available")
            return False

        success, response = self.run_test(
            "Chat with OpenAI",
            "POST",
            "chat",
            200,
            data={
                "conversation_id": self.conversation_id,
                "message": "Hello, this is a test message for OpenAI",
                "model": "openai"
            }
        )
        return success

    def test_chat_gemini(self):
        """Test chat with Gemini model"""
        if not self.conversation_id:
            self.log_test("Chat Gemini", False, "No conversation ID available")
            return False

        success, response = self.run_test(
            "Chat with Gemini",
            "POST",
            "chat",
            200,
            data={
                "conversation_id": self.conversation_id,
                "message": "Hello, this is a test message for Gemini",
                "model": "gemini"
            }
        )
        return success

    def test_chat_anthropic(self):
        """Test chat with Anthropic model"""
        if not self.conversation_id:
            self.log_test("Chat Anthropic", False, "No conversation ID available")
            return False

        success, response = self.run_test(
            "Chat with Anthropic",
            "POST",
            "chat",
            200,
            data={
                "conversation_id": self.conversation_id,
                "message": "Hello, this is a test message for Anthropic",
                "model": "anthropic"
            }
        )
        return success

    def test_delete_conversation(self):
        """Test deleting a conversation"""
        if not self.conversation_id:
            self.log_test("Delete Conversation", False, "No conversation ID available")
            return False

        return self.run_test(
            "Delete Conversation",
            "DELETE",
            f"conversations/{self.conversation_id}",
            200
        )

    def run_all_tests(self):
        """Run all backend tests"""
        print("🚀 Starting Maffins AI Backend Tests")
        print("=" * 50)

        # Test basic API connectivity
        self.test_root_endpoint()

        # Test conversation management
        self.test_create_conversation()
        self.test_get_conversations()
        self.test_get_messages()

        # Test chat functionality with different models
        self.test_chat_openai()
        self.test_chat_gemini() 
        self.test_chat_anthropic()

        # Test conversation deletion
        self.test_delete_conversation()

        # Print summary
        print("\n" + "=" * 50)
        print(f"📊 Test Summary: {self.tests_passed}/{self.tests_run} tests passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return 0
        else:
            print("⚠️  Some tests failed. Check the details above.")
            return 1

def main():
    tester = MaffinsAITester()
    return tester.run_all_tests()

if __name__ == "__main__":
    sys.exit(main())
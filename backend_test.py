#!/usr/bin/env python3
"""
Digital Twin BMS Dashboard Backend API Testing
Tests all API endpoints for the BMS dashboard backend
"""

import requests
import json
import time
from datetime import datetime
from typing import Dict, List, Any

# Configuration
BASE_URL = "https://smart-battery-dash.preview.emergentagent.com/api"
TIMEOUT = 30

class BMSAPITester:
    def __init__(self, base_url: str):
        self.base_url = base_url
        self.session = requests.Session()
        self.test_results = []
        
    def log_test(self, test_name: str, success: bool, message: str, data: Any = None):
        """Log test results"""
        result = {
            "test": test_name,
            "success": success,
            "message": message,
            "timestamp": datetime.now().isoformat(),
            "data": data
        }
        self.test_results.append(result)
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} {test_name}: {message}")
        
    def test_root_endpoint(self):
        """Test GET /api/ - Root endpoint"""
        try:
            response = self.session.get(f"{self.base_url}/", timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                if "message" in data and "Digital Twin BMS Dashboard API" in data["message"]:
                    self.log_test("Root Endpoint", True, f"Status: {response.status_code}, Message: {data['message']}")
                else:
                    self.log_test("Root Endpoint", False, f"Unexpected response format: {data}")
            else:
                self.log_test("Root Endpoint", False, f"Status: {response.status_code}, Response: {response.text}")
                
        except Exception as e:
            self.log_test("Root Endpoint", False, f"Request failed: {str(e)}")
    
    def test_status_endpoint(self):
        """Test GET /api/status - System status check"""
        try:
            response = self.session.get(f"{self.base_url}/status", timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                required_fields = ["status", "database_connected", "cell_records", "pack_records", "last_updated"]
                
                missing_fields = [field for field in required_fields if field not in data]
                if not missing_fields:
                    self.log_test("Status Endpoint", True, 
                                f"Status: {response.status_code}, System: {data['status']}, DB: {data['database_connected']}")
                else:
                    self.log_test("Status Endpoint", False, f"Missing fields: {missing_fields}")
            else:
                self.log_test("Status Endpoint", False, f"Status: {response.status_code}, Response: {response.text}")
                
        except Exception as e:
            self.log_test("Status Endpoint", False, f"Request failed: {str(e)}")
    
    def test_mock_cells_endpoint(self):
        """Test GET /api/cells/mock - Mock cell data generation (16 cells)"""
        try:
            response = self.session.get(f"{self.base_url}/cells/mock", timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                
                # Check if it's a list of 16 cells
                if isinstance(data, list) and len(data) == 16:
                    # Validate first cell structure and data ranges
                    cell = data[0]
                    required_fields = ["cell_id", "voltage", "current", "temperature", "soc", "balancing_status"]
                    missing_fields = [field for field in required_fields if field not in cell]
                    
                    if not missing_fields:
                        # Validate data ranges
                        voltage_valid = 3.0 <= cell["voltage"] <= 4.2
                        temp_valid = 20.0 <= cell["temperature"] <= 50.0
                        soc_valid = 0.0 <= cell["soc"] <= 100.0
                        
                        if voltage_valid and temp_valid and soc_valid:
                            self.log_test("Mock Cells Endpoint", True, 
                                        f"16 cells generated with valid ranges. Sample: V={cell['voltage']}V, T={cell['temperature']}°C, SoC={cell['soc']}%")
                        else:
                            self.log_test("Mock Cells Endpoint", False, 
                                        f"Data out of range: V={cell['voltage']}, T={cell['temperature']}, SoC={cell['soc']}")
                    else:
                        self.log_test("Mock Cells Endpoint", False, f"Missing fields in cell data: {missing_fields}")
                else:
                    self.log_test("Mock Cells Endpoint", False, f"Expected 16 cells, got {len(data) if isinstance(data, list) else 'non-list'}")
            else:
                self.log_test("Mock Cells Endpoint", False, f"Status: {response.status_code}, Response: {response.text}")
                
        except Exception as e:
            self.log_test("Mock Cells Endpoint", False, f"Request failed: {str(e)}")
    
    def test_mock_pack_endpoint(self):
        """Test GET /api/pack/mock - Mock pack data generation"""
        try:
            response = self.session.get(f"{self.base_url}/pack/mock", timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                required_fields = ["pack_voltage", "pack_current", "pack_soc", "pack_soh", "fault_status"]
                missing_fields = [field for field in required_fields if field not in data]
                
                if not missing_fields:
                    # Validate data ranges
                    voltage_valid = 55.0 <= data["pack_voltage"] <= 65.0  # 16S pack
                    soc_valid = 0.0 <= data["pack_soc"] <= 100.0
                    soh_valid = 80.0 <= data["pack_soh"] <= 100.0
                    fault_valid = data["fault_status"] in ["normal", "warning", "fault"]
                    
                    if voltage_valid and soc_valid and soh_valid and fault_valid:
                        self.log_test("Mock Pack Endpoint", True, 
                                    f"Pack data valid: V={data['pack_voltage']}V, SoC={data['pack_soc']}%, SoH={data['pack_soh']}%, Status={data['fault_status']}")
                    else:
                        self.log_test("Mock Pack Endpoint", False, 
                                    f"Data out of range: V={data['pack_voltage']}, SoC={data['pack_soc']}, SoH={data['pack_soh']}, Status={data['fault_status']}")
                else:
                    self.log_test("Mock Pack Endpoint", False, f"Missing fields: {missing_fields}")
            else:
                self.log_test("Mock Pack Endpoint", False, f"Status: {response.status_code}, Response: {response.text}")
                
        except Exception as e:
            self.log_test("Mock Pack Endpoint", False, f"Request failed: {str(e)}")
    
    def test_mock_anomaly_endpoint(self):
        """Test GET /api/anomaly/mock - Mock anomaly data"""
        try:
            response = self.session.get(f"{self.base_url}/anomaly/mock", timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                required_fields = ["anomaly_type", "confidence_level", "predicted_soh", "actual_soh", "description", "severity"]
                missing_fields = [field for field in required_fields if field not in data]
                
                if not missing_fields:
                    # Validate data ranges and types
                    confidence_valid = 0.0 <= data["confidence_level"] <= 1.0
                    soh_valid = 0.0 <= data["predicted_soh"] <= 100.0 and 0.0 <= data["actual_soh"] <= 100.0
                    severity_valid = data["severity"] in ["low", "medium", "high"]
                    
                    if confidence_valid and soh_valid and severity_valid:
                        self.log_test("Mock Anomaly Endpoint", True, 
                                    f"Anomaly data valid: Type={data['anomaly_type']}, Confidence={data['confidence_level']}, Severity={data['severity']}")
                    else:
                        self.log_test("Mock Anomaly Endpoint", False, 
                                    f"Data validation failed: Confidence={data['confidence_level']}, Severity={data['severity']}")
                else:
                    self.log_test("Mock Anomaly Endpoint", False, f"Missing fields: {missing_fields}")
            else:
                self.log_test("Mock Anomaly Endpoint", False, f"Status: {response.status_code}, Response: {response.text}")
                
        except Exception as e:
            self.log_test("Mock Anomaly Endpoint", False, f"Request failed: {str(e)}")
    
    def test_mock_hardware_endpoint(self):
        """Test GET /api/hardware/mock - Mock hardware control data"""
        try:
            response = self.session.get(f"{self.base_url}/hardware/mock", timeout=TIMEOUT)
            
            if response.status_code == 200:
                data = response.json()
                required_fields = ["relay_status", "mosfet_status", "balancing_active", "fault_trigger", "manual_override"]
                missing_fields = [field for field in required_fields if field not in data]
                
                if not missing_fields:
                    # Validate structure
                    relay_valid = isinstance(data["relay_status"], dict)
                    mosfet_valid = isinstance(data["mosfet_status"], dict)
                    bool_fields_valid = all(isinstance(data[field], bool) for field in ["balancing_active", "fault_trigger", "manual_override"])
                    
                    if relay_valid and mosfet_valid and bool_fields_valid:
                        self.log_test("Mock Hardware Endpoint", True, 
                                    f"Hardware data valid: Relays={len(data['relay_status'])}, MOSFETs={len(data['mosfet_status'])}, Balancing={data['balancing_active']}")
                    else:
                        self.log_test("Mock Hardware Endpoint", False, "Data structure validation failed")
                else:
                    self.log_test("Mock Hardware Endpoint", False, f"Missing fields: {missing_fields}")
            else:
                self.log_test("Mock Hardware Endpoint", False, f"Status: {response.status_code}, Response: {response.text}")
                
        except Exception as e:
            self.log_test("Mock Hardware Endpoint", False, f"Request failed: {str(e)}")
    
    def test_csv_export_endpoint(self):
        """Test GET /api/export/csv - CSV export functionality"""
        try:
            response = self.session.get(f"{self.base_url}/export/csv", timeout=TIMEOUT)
            
            if response.status_code == 200:
                # Check if response is CSV format
                content_type = response.headers.get('content-type', '')
                if 'text/csv' in content_type or 'application/octet-stream' in content_type:
                    # Check if content looks like CSV
                    content = response.text
                    if 'Data Type' in content and 'Cell ID' in content:
                        self.log_test("CSV Export Endpoint", True, 
                                    f"CSV export successful, Content-Type: {content_type}, Size: {len(content)} bytes")
                    else:
                        self.log_test("CSV Export Endpoint", False, "CSV content validation failed")
                else:
                    self.log_test("CSV Export Endpoint", False, f"Unexpected content type: {content_type}")
            else:
                self.log_test("CSV Export Endpoint", False, f"Status: {response.status_code}, Response: {response.text}")
                
        except Exception as e:
            self.log_test("CSV Export Endpoint", False, f"Request failed: {str(e)}")
    
    def test_real_time_simulation(self):
        """Test that real-time simulation generates different values on subsequent calls"""
        try:
            # Make two calls to cells/mock endpoint
            response1 = self.session.get(f"{self.base_url}/cells/mock", timeout=TIMEOUT)
            time.sleep(1)  # Small delay
            response2 = self.session.get(f"{self.base_url}/cells/mock", timeout=TIMEOUT)
            
            if response1.status_code == 200 and response2.status_code == 200:
                data1 = response1.json()
                data2 = response2.json()
                
                # Compare first cell voltage values
                if len(data1) > 0 and len(data2) > 0:
                    voltage1 = data1[0]["voltage"]
                    voltage2 = data2[0]["voltage"]
                    
                    if voltage1 != voltage2:
                        self.log_test("Real-time Simulation", True, 
                                    f"Values change between calls: {voltage1}V → {voltage2}V")
                    else:
                        self.log_test("Real-time Simulation", False, 
                                    f"Values identical between calls: {voltage1}V")
                else:
                    self.log_test("Real-time Simulation", False, "Empty response data")
            else:
                self.log_test("Real-time Simulation", False, 
                            f"API calls failed: {response1.status_code}, {response2.status_code}")
                
        except Exception as e:
            self.log_test("Real-time Simulation", False, f"Request failed: {str(e)}")
    
    def run_all_tests(self):
        """Run all API tests"""
        print(f"🚀 Starting BMS Dashboard API Tests")
        print(f"📡 Base URL: {self.base_url}")
        print("=" * 80)
        
        # Run all tests
        self.test_root_endpoint()
        self.test_status_endpoint()
        self.test_mock_cells_endpoint()
        self.test_mock_pack_endpoint()
        self.test_mock_anomaly_endpoint()
        self.test_mock_hardware_endpoint()
        self.test_csv_export_endpoint()
        self.test_real_time_simulation()
        
        # Summary
        print("=" * 80)
        passed = sum(1 for result in self.test_results if result["success"])
        total = len(self.test_results)
        print(f"📊 Test Summary: {passed}/{total} tests passed")
        
        if passed == total:
            print("🎉 All tests passed! BMS Dashboard API is working correctly.")
        else:
            print("⚠️  Some tests failed. Check the details above.")
            
        return passed == total

def main():
    """Main test execution"""
    tester = BMSAPITester(BASE_URL)
    success = tester.run_all_tests()
    
    # Print detailed results for debugging
    print("\n" + "=" * 80)
    print("📋 Detailed Test Results:")
    for result in tester.test_results:
        status = "✅" if result["success"] else "❌"
        print(f"{status} {result['test']}: {result['message']}")
    
    return success

if __name__ == "__main__":
    success = main()
    exit(0 if success else 1)
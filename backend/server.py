from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Dict, Optional, Any
import uuid
from datetime import datetime, timezone
import json
import openpyxl
import io
from motor.motor_asyncio import AsyncIOMotorClient

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# BMS Data Models
class CellData(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    cell_id: int
    voltage: float
    current: float
    temperature: float
    soc: float  # State of Charge
    balancing_status: bool
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class PackData(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    pack_voltage: float
    pack_current: float
    pack_soc: float
    pack_soh: float  # State of Health
    dc_bus_current: float
    power_output: float
    efficiency: float
    max_cell_temp: float
    min_cell_temp: float
    avg_cell_temp: float
    fault_status: str  # 'normal', 'warning', 'fault'
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class AnomalyData(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    anomaly_type: str
    confidence_level: float
    predicted_soh: float
    actual_soh: float
    description: str
    severity: str  # 'low', 'medium', 'high'
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class HardwareControl(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    relay_status: Dict[str, bool]
    mosfet_status: Dict[str, bool]
    balancing_active: bool
    fault_trigger: bool
    manual_override: bool
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# Mock data generator
def generate_mock_cell_data(num_cells: int = 16) -> List[dict]:
    import random
    cells = []
    for i in range(1, num_cells + 1):
        # Generate realistic battery cell data
        base_voltage = 3.7  # Lithium-ion nominal voltage
        voltage_variation = random.uniform(-0.3, 0.3)
        voltage = base_voltage + voltage_variation
        
        current = random.uniform(-5.0, 15.0)  # Amps
        temperature = random.uniform(25.0, 45.0)  # Celsius
        soc = random.uniform(20.0, 95.0)  # Percentage
        
        cell = {
            "cell_id": i,
            "voltage": round(voltage, 3),
            "current": round(current, 2),
            "temperature": round(temperature, 1),
            "soc": round(soc, 1),
            "balancing_status": random.choice([True, False])
        }
        cells.append(cell)
    return cells

def generate_mock_pack_data() -> dict:
    import random
    pack_voltage = random.uniform(55.0, 65.0)  # 16S pack voltage
    pack_current = random.uniform(-20.0, 50.0)
    pack_soc = random.uniform(20.0, 95.0)
    pack_soh = random.uniform(85.0, 100.0)
    dc_bus_current = random.uniform(0.0, 45.0)
    power_output = pack_voltage * abs(pack_current) / 1000  # kW
    efficiency = random.uniform(92.0, 98.0)
    
    # Temperature data
    max_temp = random.uniform(35.0, 50.0)
    min_temp = max_temp - random.uniform(5.0, 15.0)
    avg_temp = (max_temp + min_temp) / 2
    
    # Fault status logic
    fault_status = "normal"
    if max_temp > 45.0:
        fault_status = "warning"
    if max_temp > 50.0 or min(pack_soc, pack_soh) < 20.0:
        fault_status = "fault"
    
    return {
        "pack_voltage": round(pack_voltage, 2),
        "pack_current": round(pack_current, 2),
        "pack_soc": round(pack_soc, 1),
        "pack_soh": round(pack_soh, 1),
        "dc_bus_current": round(dc_bus_current, 2),
        "power_output": round(power_output, 3),
        "efficiency": round(efficiency, 1),
        "max_cell_temp": round(max_temp, 1),
        "min_cell_temp": round(min_temp, 1),
        "avg_cell_temp": round(avg_temp, 1),
        "fault_status": fault_status
    }

def generate_mock_anomaly_data() -> dict:
    import random
    anomaly_types = ["cell_imbalance", "temperature_drift", "capacity_degradation", "internal_resistance"]
    severities = ["low", "medium", "high"]
    
    predicted_soh = random.uniform(80.0, 95.0)
    actual_soh = predicted_soh + random.uniform(-5.0, 5.0)
    
    return {
        "anomaly_type": random.choice(anomaly_types),
        "confidence_level": round(random.uniform(0.6, 0.95), 2),
        "predicted_soh": round(predicted_soh, 1),
        "actual_soh": round(actual_soh, 1),
        "description": f"ML detected potential {random.choice(anomaly_types).replace('_', ' ')}",
        "severity": random.choice(severities)
    }

def generate_mock_hardware_control() -> dict:
    import random
    return {
        "relay_status": {
            "main_contactor": random.choice([True, False]),
            "precharge_relay": random.choice([True, False]),
            "negative_contactor": random.choice([True, False])
        },
        "mosfet_status": {
            "cell_1_4": random.choice([True, False]),
            "cell_5_8": random.choice([True, False]),
            "cell_9_12": random.choice([True, False]),
            "cell_13_16": random.choice([True, False])
        },
        "balancing_active": random.choice([True, False]),
        "fault_trigger": random.choice([True, False]),
        "manual_override": False
    }

# API Routes
@api_router.get("/")
async def root():
    return {"message": "Digital Twin BMS Dashboard API"}

# Real-time data endpoints
@api_router.get("/cells/mock", response_model=List[CellData])
async def get_mock_cell_data():
    """Generate mock cell data for real-time simulation"""
    mock_cells = generate_mock_cell_data(16)
    cell_objects = [CellData(**cell) for cell in mock_cells]
    return cell_objects

@api_router.get("/pack/mock", response_model=PackData)
async def get_mock_pack_data():
    """Generate mock pack data for real-time simulation"""
    mock_pack = generate_mock_pack_data()
    pack_object = PackData(**mock_pack)
    return pack_object

@api_router.get("/anomaly/mock", response_model=AnomalyData)
async def get_mock_anomaly_data():
    """Generate mock anomaly data"""
    mock_anomaly = generate_mock_anomaly_data()
    anomaly_object = AnomalyData(**mock_anomaly)
    return anomaly_object

@api_router.get("/hardware/mock", response_model=HardwareControl)
async def get_mock_hardware_data():
    """Generate mock hardware control data"""
    mock_hardware = generate_mock_hardware_control()
    hardware_object = HardwareControl(**mock_hardware)
    return hardware_object

# Historical data endpoints
@api_router.get("/cells", response_model=List[CellData])
async def get_cells():
    """Get stored cell data"""
    cells = await db.cells.find().sort("timestamp", -1).limit(100).to_list(100)
    return [CellData(**cell) for cell in cells]

@api_router.post("/cells", response_model=CellData)
async def create_cell_data(cell_data: CellData):
    """Store cell data"""
    cell_dict = cell_data.dict()
    await db.cells.insert_one(cell_dict)
    return cell_data

@api_router.get("/pack", response_model=List[PackData])
async def get_pack_data():
    """Get stored pack data"""
    packs = await db.packs.find().sort("timestamp", -1).limit(100).to_list(100)
    return [PackData(**pack) for pack in packs]

@api_router.post("/pack", response_model=PackData)
async def create_pack_data(pack_data: PackData):
    """Store pack data"""
    pack_dict = pack_data.dict()
    await db.packs.insert_one(pack_dict)
    return pack_data

# File upload endpoint
@api_router.post("/upload/excel")
async def upload_excel_file(file: UploadFile = File(...)):
    """Upload and process Excel files with BMS data"""
    if not file.filename.endswith(('.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="File must be Excel format (.xlsx or .xls)")
    
    try:
        # Read the uploaded file
        contents = await file.read()
        workbook = openpyxl.load_workbook(io.BytesIO(contents))
        
        # Process data from different sheets
        processed_data = {
            "cells": [],
            "pack": [],
            "message": "File processed successfully"
        }
        
        # Check for cell data sheet
        if "Cells" in workbook.sheetnames:
            cell_sheet = workbook["Cells"]
            for row in cell_sheet.iter_rows(min_row=2, values_only=True):
                if row[0] is not None:  # Skip empty rows
                    cell_data = {
                        "cell_id": int(row[0]) if row[0] else 0,
                        "voltage": float(row[1]) if row[1] else 0.0,
                        "current": float(row[2]) if row[2] else 0.0,
                        "temperature": float(row[3]) if row[3] else 0.0,
                        "soc": float(row[4]) if row[4] else 0.0,
                        "balancing_status": bool(row[5]) if row[5] else False
                    }
                    processed_data["cells"].append(cell_data)
        
        # Check for pack data sheet
        if "Pack" in workbook.sheetnames:
            pack_sheet = workbook["Pack"]
            for row in pack_sheet.iter_rows(min_row=2, values_only=True):
                if row[0] is not None:
                    pack_data = {
                        "pack_voltage": float(row[0]) if row[0] else 0.0,
                        "pack_current": float(row[1]) if row[1] else 0.0,
                        "pack_soc": float(row[2]) if row[2] else 0.0,
                        "pack_soh": float(row[3]) if row[3] else 0.0,
                        "dc_bus_current": float(row[4]) if row[4] else 0.0,
                        "power_output": float(row[5]) if row[5] else 0.0,
                        "efficiency": float(row[6]) if row[6] else 0.0,
                        "max_cell_temp": float(row[7]) if row[7] else 0.0,
                        "min_cell_temp": float(row[8]) if row[8] else 0.0,
                        "avg_cell_temp": float(row[9]) if row[9] else 0.0,
                        "fault_status": str(row[10]) if row[10] else "normal"
                    }
                    processed_data["pack"].append(pack_data)
        
        # Store processed data in database
        if processed_data["cells"]:
            cell_objects = [CellData(**cell) for cell in processed_data["cells"]]
            cell_dicts = [cell.dict() for cell in cell_objects]
            await db.cells.insert_many(cell_dicts)
        
        if processed_data["pack"]:
            pack_objects = [PackData(**pack) for pack in processed_data["pack"]]
            pack_dicts = [pack.dict() for pack in pack_objects]
            await db.packs.insert_many(pack_dicts)
        
        return JSONResponse(content=processed_data)
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing file: {str(e)}")

# Export endpoints
@api_router.get("/export/csv")
async def export_csv():
    """Export data as CSV file"""
    import csv
    import tempfile
    
    # Get recent data
    cells = await db.cells.find().sort("timestamp", -1).limit(100).to_list(100)
    packs = await db.packs.find().sort("timestamp", -1).limit(100).to_list(100)
    
    # Create temporary CSV file
    with tempfile.NamedTemporaryFile(mode='w', delete=False, suffix='.csv') as f:
        writer = csv.writer(f)
        
        # Write cell data
        writer.writerow(["Data Type", "Cell ID", "Voltage", "Current", "Temperature", "SoC", "Balancing", "Timestamp"])
        for cell in cells:
            writer.writerow([
                "Cell", cell.get("cell_id"), cell.get("voltage"), cell.get("current"),
                cell.get("temperature"), cell.get("soc"), cell.get("balancing_status"),
                cell.get("timestamp")
            ])
        
        # Write pack data
        writer.writerow([])  # Empty row
        writer.writerow(["Pack Voltage", "Pack Current", "Pack SoC", "Pack SoH", "DC Bus Current", "Power Output", "Efficiency", "Fault Status", "Timestamp"])
        for pack in packs:
            writer.writerow([
                pack.get("pack_voltage"), pack.get("pack_current"), pack.get("pack_soc"),
                pack.get("pack_soh"), pack.get("dc_bus_current"), pack.get("power_output"),
                pack.get("efficiency"), pack.get("fault_status"), pack.get("timestamp")
            ])
        
        temp_file_path = f.name
    
    return FileResponse(temp_file_path, filename="bms_data_export.csv", media_type="text/csv")

# System status endpoint
@api_router.get("/status")
async def get_system_status():
    """Get overall system status"""
    # Count documents in collections
    cell_count = await db.cells.count_documents({})
    pack_count = await db.packs.count_documents({})
    
    return {
        "status": "online",
        "database_connected": True,
        "cell_records": cell_count,
        "pack_records": pack_count,
        "last_updated": datetime.now(timezone.utc).isoformat()
    }

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

from contextlib import asynccontextmanager

@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    client.close()

app = FastAPI(lifespan=lifespan)
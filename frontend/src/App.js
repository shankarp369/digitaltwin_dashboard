import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import { 
  Battery, Thermometer, Zap, Activity, AlertTriangle, 
  CheckCircle, XCircle, Upload, Download, Settings,
  TrendingUp, BarChart3, Gauge, Cpu
} from 'lucide-react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell
} from 'recharts';
import './App.css';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8001';

function App() {
  // State management
  const [activeScreen, setActiveScreen] = useState('dashboard');
  const [cellData, setCellData] = useState([]);
  const [packData, setPackData] = useState(null);
  const [anomalyData, setAnomalyData] = useState(null);
  const [hardwareData, setHardwareData] = useState(null);
  const [systemStatus, setSystemStatus] = useState('normal');
  const [isLoading, setIsLoading] = useState(true);
  const [historicalData, setHistoricalData] = useState([]);
  const [uploadStatus, setUploadStatus] = useState('');
  const [lastUpdate, setLastUpdate] = useState(Date.now());
  
  // Refs to prevent unnecessary re-renders
  const intervalRef = useRef(null);
  const mountedRef = useRef(true);

  // Real-time data fetching with optimized updates
  const fetchMockData = useCallback(async () => {
    if (!mountedRef.current) return;
    
    try {
      const [cellsRes, packRes, anomalyRes, hardwareRes] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/cells/mock`),
        axios.get(`${BACKEND_URL}/api/pack/mock`),
        axios.get(`${BACKEND_URL}/api/anomaly/mock`),
        axios.get(`${BACKEND_URL}/api/hardware/mock`)
      ]);
      
      if (!mountedRef.current) return;
      
      // Batch state updates to prevent multiple re-renders
      const newSystemStatus = packRes.data.fault_status === 'fault' ? 'fault' : 
                              packRes.data.fault_status === 'warning' ? 'warning' : 'normal';
      
      const timestamp = new Date().toLocaleTimeString();
      const newHistoricalPoint = {
        time: timestamp,
        soc: packRes.data.pack_soc,
        voltage: packRes.data.pack_voltage,
        current: packRes.data.pack_current,
        power: packRes.data.power_output,
        efficiency: packRes.data.efficiency,
        temperature: packRes.data.avg_cell_temp
      };
      
      // Update all states in a single batch
      setCellData(cellsRes.data);
      setPackData(packRes.data);
      setAnomalyData(anomalyRes.data);
      setHardwareData(hardwareRes.data);
      setSystemStatus(newSystemStatus);
      setHistoricalData(prev => [...prev.slice(-19), newHistoricalPoint]);
      setLastUpdate(Date.now());
      setIsLoading(false);
      
    } catch (error) {
      if (mountedRef.current) {
        console.error('Error fetching data:', error);
        setSystemStatus('fault');
        setIsLoading(false);
      }
    }
  }, []);

  // Auto-update with cleanup
  useEffect(() => {
    mountedRef.current = true;
    
    // Initial fetch
    fetchMockData();
    
    // Set up interval with ref tracking
    intervalRef.current = setInterval(() => {
      if (mountedRef.current) {
        fetchMockData();
      }
    }, 2000); // Reduced frequency to 2 seconds for smoother UX
    
    // Cleanup function
    return () => {
      mountedRef.current = false;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [fetchMockData]);

  // Memoized Status indicator component to prevent unnecessary re-renders
  const StatusIndicator = React.memo(({ status }) => {
    const statusConfig = useMemo(() => ({
      normal: { icon: CheckCircle, color: 'text-green-500', bg: 'bg-green-100', text: 'Normal' },
      warning: { icon: AlertTriangle, color: 'text-yellow-500', bg: 'bg-yellow-100', text: 'Warning' },
      fault: { icon: XCircle, color: 'text-red-500', bg: 'bg-red-100', text: 'Fault' }
    }), []);
    
    const config = statusConfig[status] || statusConfig.normal;
    const Icon = config.icon;
    
    return (
      <div className={`flex items-center space-x-2 px-3 py-1 rounded-full ${config.bg}`}>
        <Icon className={`w-4 h-4 ${config.color}`} />
        <span className={`text-sm font-medium ${config.color}`}>{config.text}</span>
      </div>
    );
  });

  // Metric card component
  const MetricCard = ({ icon: Icon, title, value, unit, status, subtitle }) => {
    const getStatusColor = (status) => {
      switch (status) {
        case 'normal': return 'border-green-200 bg-green-50';
        case 'warning': return 'border-yellow-200 bg-yellow-50';
        case 'fault': return 'border-red-200 bg-red-50';
        default: return 'border-gray-200 bg-white';
      }
    };
    
    return (
      <div className={`p-6 rounded-xl border-2 ${getStatusColor(status)} shadow-lg hover:shadow-xl transition-all duration-300`}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-600">{title}</p>
            <p className="text-3xl font-bold text-gray-900 mt-2">
              {value} <span className="text-lg text-gray-500">{unit}</span>
            </p>
            {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
          </div>
          <Icon className="w-12 h-12 text-blue-600" />
        </div>
      </div>
    );
  };

  // Cell grid component
  const CellGrid = ({ cells }) => {
    return (
      <div className="grid grid-cols-4 gap-4">
        {cells.map((cell) => {
          const getStatusColor = () => {
            if (cell.temperature > 40) return 'border-red-300 bg-red-50';
            if (cell.voltage < 3.2 || cell.temperature > 35) return 'border-yellow-300 bg-yellow-50';
            return 'border-green-300 bg-green-50';
          };
          
          return (
            <div key={cell.cell_id} className={`p-4 rounded-lg border-2 ${getStatusColor()} shadow-md`}>
              <div className="text-center">
                <h4 className="font-semibold text-gray-800">Cell {cell.cell_id}</h4>
                <div className="mt-2 space-y-1">
                  <p className="text-sm"><span className="font-medium">{cell.voltage}V</span></p>
                  <p className="text-sm"><span className="font-medium">{cell.current}A</span></p>
                  <p className="text-sm"><span className="font-medium">{cell.temperature}°C</span></p>
                  <p className="text-sm"><span className="font-medium">{cell.soc}%</span></p>
                  <div className="flex justify-center">
                    <span className={`inline-block w-3 h-3 rounded-full ${
                      cell.balancing_status ? 'bg-blue-500' : 'bg-gray-300'
                    }`}></span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // File upload handler
  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      setUploadStatus('Uploading...');
      const response = await axios.post(`${BACKEND_URL}/api/upload/excel`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setUploadStatus('Upload successful!');
      console.log('Upload response:', response.data);
    } catch (error) {
      setUploadStatus('Upload failed!');
      console.error('Upload error:', error);
    }
  };

  // CSV export handler
  const handleExportCSV = async () => {
    try {
      const response = await axios.get(`${BACKEND_URL}/api/export/csv`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'bms_data_export.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Export error:', error);
    }
  };

  // Screen components
  const DashboardScreen = () => (
    <div className="space-y-8">
      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
        <MetricCard 
          icon={Battery} 
          title="State of Charge" 
          value={packData?.pack_soc?.toFixed(1) || '0'} 
          unit="%" 
          status={packData?.pack_soc > 20 ? 'normal' : 'warning'}
        />
        <MetricCard 
          icon={TrendingUp} 
          title="State of Health" 
          value={packData?.pack_soh?.toFixed(1) || '0'} 
          unit="%" 
          status={packData?.pack_soh > 80 ? 'normal' : 'warning'}
        />
        <MetricCard 
          icon={Zap} 
          title="Pack Voltage" 
          value={packData?.pack_voltage?.toFixed(1) || '0'} 
          unit="V" 
          status="normal"
        />
        <MetricCard 
          icon={Thermometer} 
          title="Max Cell Temp" 
          value={packData?.max_cell_temp?.toFixed(1) || '0'} 
          unit="°C" 
          status={packData?.max_cell_temp > 45 ? 'warning' : 'normal'}
        />
        <MetricCard 
          icon={Activity} 
          title="Power Output" 
          value={packData?.power_output?.toFixed(2) || '0'} 
          unit="kW" 
          status="normal"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* SoC vs Time */}
        <div className="bg-white p-6 rounded-xl shadow-lg">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">State of Charge vs Time</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={historicalData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="time" />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="soc" stroke="#10b981" strokeWidth={2} name="SoC (%)" />
            </LineChart>
          </ResponsiveContainer>
        </div>
        
        {/* Pack Current vs Time */}
        <div className="bg-white p-6 rounded-xl shadow-lg">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Pack Current vs Time</h3>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={historicalData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="time" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="current" stroke="#3b82f6" fill="#93c5fd" name="Current (A)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* System Alerts */}
      <div className="bg-white p-6 rounded-xl shadow-lg">
        <h3 className="text-lg font-semibold mb-4 text-gray-800">System Alerts</h3>
        <div className="space-y-3">
          {packData?.fault_status === 'fault' && (
            <div className="flex items-center space-x-3 p-4 bg-red-50 border-l-4 border-red-400 rounded">
              <XCircle className="w-5 h-5 text-red-500" />
              <span className="text-red-700">Critical fault detected - System protection active</span>
            </div>
          )}
          {packData?.max_cell_temp > 45 && (
            <div className="flex items-center space-x-3 p-4 bg-yellow-50 border-l-4 border-yellow-400 rounded">
              <AlertTriangle className="w-5 h-5 text-yellow-500" />
              <span className="text-yellow-700">High temperature warning - Cell {cellData.find(c => c.temperature === Math.max(...cellData.map(cell => cell.temperature)))?.cell_id}</span>
            </div>
          )}
          {packData?.pack_soc < 20 && (
            <div className="flex items-center space-x-3 p-4 bg-yellow-50 border-l-4 border-yellow-400 rounded">
              <AlertTriangle className="w-5 h-5 text-yellow-500" />
              <span className="text-yellow-700">Low State of Charge - Consider charging</span>
            </div>
          )}
          {systemStatus === 'normal' && (
            <div className="flex items-center space-x-3 p-4 bg-green-50 border-l-4 border-green-400 rounded">
              <CheckCircle className="w-5 h-5 text-green-500" />
              <span className="text-green-700">All systems operating normally</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const CellLevelScreen = () => (
    <div className="space-y-8">
      <div className="bg-white p-6 rounded-xl shadow-lg">
        <h3 className="text-lg font-semibold mb-6 text-gray-800">16S Battery Pack - Cell Level Monitoring</h3>
        <CellGrid cells={cellData} />
      </div>
      
      {/* Voltage Distribution Chart */}
      <div className="bg-white p-6 rounded-xl shadow-lg">
        <h3 className="text-lg font-semibold mb-4 text-gray-800">Cell Voltage Distribution</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={cellData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="cell_id" />
            <YAxis domain={[3.0, 4.2]} />
            <Tooltip />
            <Legend />
            <Bar dataKey="voltage" fill="#3b82f6" name="Voltage (V)" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );

  const PackLevelScreen = () => (
    <div className="space-y-8">
      {/* Pack KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <MetricCard icon={Zap} title="Pack Voltage" value={packData?.pack_voltage?.toFixed(2) || '0'} unit="V" status="normal" />
        <MetricCard icon={Activity} title="Pack Current" value={packData?.pack_current?.toFixed(2) || '0'} unit="A" status="normal" />
        <MetricCard icon={TrendingUp} title="Power Output" value={packData?.power_output?.toFixed(3) || '0'} unit="kW" status="normal" />
        <MetricCard icon={Gauge} title="Efficiency" value={packData?.efficiency?.toFixed(1) || '0'} unit="%" status="normal" />
      </div>

      {/* Power and Efficiency Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white p-6 rounded-xl shadow-lg">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Power Output Over Time</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={historicalData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="time" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="power" stroke="#f59e0b" strokeWidth={2} name="Power (kW)" />
            </LineChart>
          </ResponsiveContainer>
        </div>
        
        <div className="bg-white p-6 rounded-xl shadow-lg">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Efficiency Trend</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={historicalData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="time" />
              <YAxis domain={[90, 100]} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="efficiency" stroke="#8b5cf6" strokeWidth={2} name="Efficiency (%)" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );

  const ThermalProfileScreen = () => {
    const thermalData = cellData.map(cell => ({
      name: `Cell ${cell.cell_id}`,
      temperature: cell.temperature,
      status: cell.temperature > 40 ? 'hot' : cell.temperature > 35 ? 'warm' : 'normal'
    }));

    return (
      <div className="space-y-8">
        {/* Temperature Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <MetricCard icon={Thermometer} title="Max Temperature" value={packData?.max_cell_temp?.toFixed(1) || '0'} unit="°C" status={packData?.max_cell_temp > 45 ? 'fault' : packData?.max_cell_temp > 40 ? 'warning' : 'normal'} />
          <MetricCard icon={Thermometer} title="Min Temperature" value={packData?.min_cell_temp?.toFixed(1) || '0'} unit="°C" status="normal" />
          <MetricCard icon={Thermometer} title="Avg Temperature" value={packData?.avg_cell_temp?.toFixed(1) || '0'} unit="°C" status="normal" />
        </div>

        {/* Thermal Distribution Chart */}
        <div className="bg-white p-6 rounded-xl shadow-lg">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Cell Temperature Distribution</h3>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={thermalData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis domain={[20, 50]} />
              <Tooltip />
              <Legend />
              <Bar dataKey="temperature" fill="#dc2626" name="Temperature (°C)" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Temperature Trend */}
        <div className="bg-white p-6 rounded-xl shadow-lg">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Pack Temperature vs Time</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={historicalData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="time" />
              <YAxis domain={[20, 50]} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="temperature" stroke="#dc2626" strokeWidth={2} name="Avg Temp (°C)" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  };

  const AnomalyDetectionScreen = () => (
    <div className="space-y-8">
      {/* Anomaly Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <MetricCard 
          icon={Activity} 
          title="Anomaly Type" 
          value={anomalyData?.anomaly_type?.replace('_', ' ') || 'None'} 
          unit="" 
          status={anomalyData?.severity === 'high' ? 'fault' : anomalyData?.severity === 'medium' ? 'warning' : 'normal'} 
        />
        <MetricCard 
          icon={TrendingUp} 
          title="Confidence Level" 
          value={anomalyData?.confidence_level ? (anomalyData.confidence_level * 100).toFixed(0) : '0'} 
          unit="%" 
          status="normal" 
        />
        <MetricCard 
          icon={AlertTriangle} 
          title="Severity" 
          value={anomalyData?.severity || 'Low'} 
          unit="" 
          status={anomalyData?.severity === 'high' ? 'fault' : anomalyData?.severity === 'medium' ? 'warning' : 'normal'} 
        />
      </div>

      {/* ML Predictions Chart */}
      <div className="bg-white p-6 rounded-xl shadow-lg">
        <h3 className="text-lg font-semibold mb-4 text-gray-800">Predicted vs Actual SoH</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={[
            { name: 'Predicted SoH', value: anomalyData?.predicted_soh || 0 },
            { name: 'Actual SoH', value: anomalyData?.actual_soh || 0 }
          ]}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis domain={[75, 100]} />
            <Tooltip />
            <Legend />
            <Bar dataKey="value" fill="#059669" name="SoH (%)" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Alert Log */}
      <div className="bg-white p-6 rounded-xl shadow-lg">
        <h3 className="text-lg font-semibold mb-4 text-gray-800">ML Anomaly Detection Log</h3>
        <div className="space-y-3">
          {anomalyData && (
            <div className={`flex items-center space-x-3 p-4 rounded border-l-4 ${
              anomalyData.severity === 'high' ? 'bg-red-50 border-red-400' :
              anomalyData.severity === 'medium' ? 'bg-yellow-50 border-yellow-400' :
              'bg-blue-50 border-blue-400'
            }`}>
              <Activity className={`w-5 h-5 ${
                anomalyData.severity === 'high' ? 'text-red-500' :
                anomalyData.severity === 'medium' ? 'text-yellow-500' :
                'text-blue-500'
              }`} />
              <div>
                <p className="font-medium">{anomalyData.description}</p>
                <p className="text-sm text-gray-600">Confidence: {(anomalyData.confidence_level * 100).toFixed(0)}%</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const HardwareControlScreen = () => (
    <div className="space-y-8">
      {/* Control Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-lg">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Relay Status</h3>
          <div className="space-y-3">
            {hardwareData?.relay_status && Object.entries(hardwareData.relay_status).map(([key, value]) => (
              <div key={key} className="flex justify-between items-center">
                <span className="text-sm font-medium">{key.replace('_', ' ').toUpperCase()}</span>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  value ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                }`}>
                  {value ? 'ON' : 'OFF'}
                </span>
              </div>
            ))}
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-xl shadow-lg">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">MOSFET Status</h3>
          <div className="space-y-3">
            {hardwareData?.mosfet_status && Object.entries(hardwareData.mosfet_status).map(([key, value]) => (
              <div key={key} className="flex justify-between items-center">
                <span className="text-sm font-medium">{key.replace('_', ' ').toUpperCase()}</span>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  value ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                }`}>
                  {value ? 'ON' : 'OFF'}
                </span>
              </div>
            ))}
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-xl shadow-lg">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Control Status</h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">Balancing Active</span>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                hardwareData?.balancing_active ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-800'
              }`}>
                {hardwareData?.balancing_active ? 'ACTIVE' : 'INACTIVE'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">Fault Trigger</span>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                hardwareData?.fault_trigger ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'
              }`}>
                {hardwareData?.fault_trigger ? 'TRIGGERED' : 'NORMAL'}
              </span>
            </div>
          </div>
        </div>
      </div>
      
      {/* Manual Controls */}
      <div className="bg-white p-6 rounded-xl shadow-lg">
        <h3 className="text-lg font-semibold mb-4 text-gray-800">Manual Override Controls</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
            Toggle Balancing
          </button>
          <button className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors">
            Emergency Cutoff
          </button>
          <button className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors">
            Reset System
          </button>
        </div>
      </div>
    </div>
  );

  const SettingsScreen = () => (
    <div className="space-y-8">
      {/* File Upload */}
      <div className="bg-white p-6 rounded-xl shadow-lg">
        <h3 className="text-lg font-semibold mb-4 text-gray-800">Data Upload</h3>
        <div className="space-y-4">
          <div className="flex items-center space-x-4">
            <label className="flex items-center justify-center w-full px-6 py-4 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-colors">
              <Upload className="w-6 h-6 text-gray-400 mr-2" />
              <span className="text-gray-600">Upload Excel File (.xlsx)</span>
              <input type="file" className="hidden" accept=".xlsx,.xls" onChange={handleFileUpload} />
            </label>
          </div>
          {uploadStatus && (
            <p className={`text-sm ${
              uploadStatus.includes('successful') ? 'text-green-600' : 
              uploadStatus.includes('failed') ? 'text-red-600' : 'text-blue-600'
            }`}>
              {uploadStatus}
            </p>
          )}
        </div>
      </div>

      {/* Data Export */}
      <div className="bg-white p-6 rounded-xl shadow-lg">
        <h3 className="text-lg font-semibold mb-4 text-gray-800">Data Export</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button 
            onClick={handleExportCSV}
            className="flex items-center justify-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
          >
            <Download className="w-4 h-4 mr-2" />
            Export CSV
          </button>
          <button className="flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
            <Download className="w-4 h-4 mr-2" />
            Export Excel
          </button>
          <button className="flex items-center justify-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors">
            <Download className="w-4 h-4 mr-2" />
            Export PDF
          </button>
        </div>
      </div>

      {/* System Configuration */}
      <div className="bg-white p-6 rounded-xl shadow-lg">
        <h3 className="text-lg font-semibold mb-4 text-gray-800">System Configuration</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Overvoltage Threshold (V)</label>
            <input type="number" className="w-full px-3 py-2 border border-gray-300 rounded-lg" defaultValue="4.2" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Temperature Cutoff (°C)</label>
            <input type="number" className="w-full px-3 py-2 border border-gray-300 rounded-lg" defaultValue="50" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Balancing Trigger (mV)</label>
            <input type="number" className="w-full px-3 py-2 border border-gray-300 rounded-lg" defaultValue="50" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Update Frequency (sec)</label>
            <input type="number" className="w-full px-3 py-2 border border-gray-300 rounded-lg" defaultValue="1" />
          </div>
        </div>
        <button className="mt-4 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
          Save Configuration
        </button>
      </div>
    </div>
  );

  // Navigation items
  const navigationItems = [
    { id: 'dashboard', label: 'Dashboard Home', icon: BarChart3 },
    { id: 'cells', label: 'Cell-Level Monitoring', icon: Battery },
    { id: 'pack', label: 'Pack-Level Health', icon: TrendingUp },
    { id: 'thermal', label: 'Thermal Profile', icon: Thermometer },
    { id: 'anomaly', label: 'Anomaly Detection', icon: Activity },
    { id: 'hardware', label: 'Hardware Control', icon: Cpu },
    { id: 'settings', label: 'Settings & Export', icon: Settings }
  ];

  const screenComponents = {
    dashboard: DashboardScreen,
    cells: CellLevelScreen,
    pack: PackLevelScreen,
    thermal: ThermalProfileScreen,
    anomaly: AnomalyDetectionScreen,
    hardware: HardwareControlScreen,
    settings: SettingsScreen
  };

  const ActiveScreenComponent = screenComponents[activeScreen];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-lg border-b border-gray-200">
        <div className="max-w-full px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Digital Twin BMS Dashboard</h1>
              <p className="text-sm text-gray-600 mt-1">Intelligent Battery Management System with ML Analytics</p>
            </div>
            <div className="flex items-center space-x-6">
              <StatusIndicator status={systemStatus} />
              <div className="text-sm text-gray-600">
                <p>Last Updated: {new Date().toLocaleTimeString()}</p>
                <p>Data Source: Mock Simulation</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <aside className="w-64 bg-white shadow-lg border-r border-gray-200 min-h-screen">
          <nav className="p-4">
            <ul className="space-y-2">
              {navigationItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      onClick={() => setActiveScreen(item.id)}
                      className={`w-full flex items-center space-x-3 px-4 py-3 text-left rounded-lg transition-colors ${
                        activeScreen === item.id
                          ? 'bg-blue-600 text-white'
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="text-sm font-medium">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-8">
          {isLoading && (
            <div className="flex items-center justify-center p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          )}
          {!isLoading && ActiveScreenComponent && <ActiveScreenComponent />}
        </main>
      </div>
    </div>
  );
}

export default App;
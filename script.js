//import { Chart } from "@/components/ui/chart"
// ============================================
// HYBRID RENEWABLE ENERGY DASHBOARD
// Plain JavaScript with Chart.js (loaded via CDN)
// ============================================

// ============================================
// CONFIGURATION & STATE MANAGEMENT
// ============================================
// Redirect if not logged in
if (!localStorage.getItem("isLoggedIn")) {
  window.location.href = "login.html";
}
document.getElementById("logoutBtn").addEventListener("click", () => {
  localStorage.removeItem("isLoggedIn");
  window.location.href = "login.html";
});

// Global configuration object
const config = {
  updateInterval: 5000, // milliseconds
  maxSolar: 100, // kW
  maxWind: 80, // kW
  batteryCapacity: 50, // kWh
  maxDemand: 120, // kW
  dataPoints: 20, // number of historical data points to keep
}

// Global state to track energy data
const state = {
  currentData: {
    solar: 0,
    wind: 0,
    battery: 50, // Start at 50% SOC
    demand: 0,
    grid: 0,
  },
  previousData: {
    solar: 0,
    wind: 0,
    battery: 50,
  },
  history: {
    solar: [],
    wind: [],
    demand: [],
    timestamps: [],
  },
  totals: {
    solar: 0,
    wind: 0,
    demand: 0,
    grid: 0,
  },
  weather: {
    isCloudy: false,
    isWindy: true,
  },
}

// Chart instances
const charts = {
  solar: null,
  wind: null,
  battery: null,
  energyMix: null,
}

// ============================================
// SIMULATION LOGIC
// ============================================

/**
 * Simulates solar generation based on time of day and weather
 * Solar generation follows a bell curve during daylight hours
 */
function simulateSolar() {
  const hour = new Date().getHours()

  // Solar only generates between 6 AM and 8 PM
  if (hour < 6 || hour > 20) {
    return 0
  }

  // Peak solar at noon (hour 12)
  // Using a sine wave to simulate realistic solar curve
  const hoursSinceSunrise = hour - 6
  const dayLength = 14 // 6 AM to 8 PM
  const solarCurve = Math.sin((hoursSinceSunrise / dayLength) * Math.PI)

  // Base generation from curve
  let generation = config.maxSolar * solarCurve

  // Weather impact: cloudy reduces generation by 40-60%
  if (state.weather.isCloudy) {
    generation *= 0.4 + Math.random() * 0.2
  }

  // Add some random variation (±10%)
  generation *= 0.9 + Math.random() * 0.2

  return Math.max(0, generation)
}

/**
 * Simulates wind generation based on weather conditions
 * Wind is more variable and less predictable than solar
 */
function simulateWind() {
  let generation

  if (state.weather.isWindy) {
    // High wind: 60-100% of capacity
    generation = config.maxWind * (0.6 + Math.random() * 0.4)
  } else {
    // Low wind: 10-40% of capacity
    generation = config.maxWind * (0.1 + Math.random() * 0.3)
  }

  // Wind can have sudden gusts or lulls (±20% variation)
  generation *= 0.8 + Math.random() * 0.4

  return Math.max(0, generation)
}

/**
 * Simulates energy demand based on time of day
 * Demand follows typical residential/commercial patterns
 */
function simulateDemand() {
  const hour = new Date().getHours()

  // Demand pattern:
  // - Low at night (12 AM - 6 AM): 20-40% of max
  // - Rising in morning (6 AM - 9 AM): 40-70%
  // - High during day (9 AM - 5 PM): 60-90%
  // - Peak in evening (5 PM - 10 PM): 70-100%
  // - Declining at night (10 PM - 12 AM): 40-60%

  let demandFactor

  if (hour >= 0 && hour < 6) {
    demandFactor = 0.2 + Math.random() * 0.2 // 20-40%
  } else if (hour >= 6 && hour < 9) {
    demandFactor = 0.4 + Math.random() * 0.3 // 40-70%
  } else if (hour >= 9 && hour < 17) {
    demandFactor = 0.6 + Math.random() * 0.3 // 60-90%
  } else if (hour >= 17 && hour < 22) {
    demandFactor = 0.7 + Math.random() * 0.3 // 70-100%
  } else {
    demandFactor = 0.4 + Math.random() * 0.2 // 40-60%
  }

  return config.maxDemand * demandFactor
}

/**
 * Simulates battery charging/discharging based on energy balance
 * Battery SOC is constrained between 0% and 100%
 */
function simulateBattery(solar, wind, demand) {
  const totalGeneration = solar + wind
  const energyBalance = totalGeneration - demand

  // Convert power (kW) to energy change (kWh) for 5-second interval
  // 5 seconds = 5/3600 hours
  const energyChange = energyBalance * (config.updateInterval / 1000 / 3600)

  // Calculate new SOC as percentage
  const socChange = (energyChange / config.batteryCapacity) * 100
  let newSOC = state.currentData.battery + socChange

  // Constrain SOC between 0% and 100%
  newSOC = Math.max(0, Math.min(100, newSOC))

  return newSOC
}

/**
 * Calculates grid import/export based on energy balance
 * Positive = importing from grid, Negative = exporting to grid
 */
function calculateGrid(solar, wind, battery, demand) {
  const totalGeneration = solar + wind
  const energyBalance = totalGeneration - demand

  // If we have excess energy and battery is full, export to grid
  if (energyBalance > 0 && battery >= 95) {
    return -energyBalance // Negative = export
  }

  // If we have deficit and battery is low, import from grid
  if (energyBalance < 0 && battery <= 10) {
    return -energyBalance // Positive = import
  }

  // Otherwise, battery handles the balance
  return 0
}

/**
 * Randomly changes weather conditions to add variability
 * Weather changes have a 10% chance each update
 */
function updateWeather() {
  // 10% chance to toggle cloudy condition
  if (Math.random() < 0.1) {
    state.weather.isCloudy = !state.weather.isCloudy
  }

  // 10% chance to toggle windy condition
  if (Math.random() < 0.1) {
    state.weather.isWindy = !state.weather.isWindy
  }
}

/**
 * Main simulation update function
 * Called every updateInterval to generate new data
 */
function updateSimulation() {
  // Store previous values for trend calculation
  state.previousData = { ...state.currentData }

  // Update weather conditions
  updateWeather()

  // Generate new values
  const solar = simulateSolar()
  const wind = simulateWind()
  const demand = simulateDemand()
  const battery = simulateBattery(solar, wind, demand)
  const grid = calculateGrid(solar, wind, battery, demand)

  // Update current state
  state.currentData = {
    solar: solar,
    wind: wind,
    battery: battery,
    demand: demand,
    grid: grid,
  }

  // Update history for charts (keep last N data points)
  const timestamp = new Date().toLocaleTimeString()
  state.history.solar.push(solar)
  state.history.wind.push(wind)
  state.history.demand.push(demand)
  state.history.timestamps.push(timestamp)

  // Trim history to max data points
  if (state.history.solar.length > config.dataPoints) {
    state.history.solar.shift()
    state.history.wind.shift()
    state.history.demand.shift()
    state.history.timestamps.shift()
  }

  // Update totals (convert kW to kWh using time interval)
  const hours = config.updateInterval / 1000 / 3600
  state.totals.solar += solar * hours
  state.totals.wind += wind * hours
  state.totals.demand += demand * hours
  state.totals.grid += Math.abs(grid) * hours

  // Update UI
  updateMetrics()
  updateCharts()
  updateRecommendations()
  updateReports()
}

// ============================================
// UI UPDATE FUNCTIONS
// ============================================

/**
 * Updates the metric cards with current values and trends
 */
function updateMetrics() {
  const { solar, wind, battery, grid } = state.currentData
  const prev = state.previousData

  // Update values
  document.getElementById("solarValue").textContent = `${solar.toFixed(1)} kW`
  document.getElementById("windValue").textContent = `${wind.toFixed(1)} kW`
  document.getElementById("batteryValue").textContent = `${battery.toFixed(1)}%`

  // Grid status (import/export)
  const gridText =
    grid > 0 ? `Import ${grid.toFixed(1)} kW` : grid < 0 ? `Export ${Math.abs(grid).toFixed(1)} kW` : "Balanced"
  document.getElementById("gridValue").textContent = gridText

  // Update trends
  updateTrend("solarTrend", solar, prev.solar)
  updateTrend("windTrend", wind, prev.wind)
  updateTrend("batteryTrend", battery, prev.battery)

  // Grid trend
  const gridTrend = document.getElementById("gridTrend")
  if (grid > 0) {
    gridTrend.textContent = "↑ Importing"
    gridTrend.className = "metric-trend down"
  } else if (grid < 0) {
    gridTrend.textContent = "↓ Exporting"
    gridTrend.className = "metric-trend up"
  } else {
    gridTrend.textContent = "— Balanced"
    gridTrend.className = "metric-trend"
  }
}

/**
 * Updates trend indicator for a metric
 */
function updateTrend(elementId, current, previous) {
  const element = document.getElementById(elementId)
  const diff = current - previous

  if (Math.abs(diff) < 0.5) {
    element.textContent = "— Stable"
    element.className = "metric-trend"
  } else if (diff > 0) {
    element.textContent = `↑ +${diff.toFixed(1)}`
    element.className = "metric-trend up"
  } else {
    element.textContent = `↓ ${diff.toFixed(1)}`
    element.className = "metric-trend down"
  }
}

/**
 * Generates and displays intelligent recommendations
 */
function updateRecommendations() {
  const { solar, wind, battery, demand, grid } = state.currentData
  const totalGeneration = solar + wind
  const alerts = []

  // Rule 1: Excess generation
  if (totalGeneration > demand) {
    const excess = totalGeneration - demand
    if (battery < 95) {
      alerts.push({
        type: "success",
        icon: "check",
        message: `Excess generation of ${excess.toFixed(1)} kW. Charging battery (${battery.toFixed(0)}% SOC).`,
      })
    } else {
      alerts.push({
        type: "info",
        icon: "info",
        message: `Battery full. Exporting ${excess.toFixed(1)} kW to grid.`,
      })
    }
  }

  // Rule 2: Generation deficit
  if (totalGeneration < demand) {
    const deficit = demand - totalGeneration
    if (battery > 20) {
      alerts.push({
        type: "warning",
        icon: "alert",
        message: `Generation deficit of ${deficit.toFixed(1)} kW. Using battery power (${battery.toFixed(0)}% SOC).`,
      })
    } else {
      alerts.push({
        type: "error",
        icon: "alert",
        message: `Low battery (${battery.toFixed(0)}% SOC). Importing ${deficit.toFixed(1)} kW from grid.`,
      })
    }
  }

  // Rule 3: Cloudy weather forecast
  if (state.weather.isCloudy) {
    alerts.push({
      type: "warning",
      icon: "alert",
      message: "Cloudy conditions detected. Solar generation reduced. Preserve battery for evening loads.",
    })
  }

  // Rule 4: Low wind conditions
  if (!state.weather.isWindy) {
    alerts.push({
      type: "info",
      icon: "info",
      message: "Low wind conditions. Wind generation below optimal levels.",
    })
  }

  // Rule 5: Battery health
  if (battery < 20) {
    alerts.push({
      type: "error",
      icon: "alert",
      message: "Battery SOC critically low. Consider reducing non-essential loads.",
    })
  } else if (battery > 80) {
    alerts.push({
      type: "success",
      icon: "check",
      message: "Battery well charged. System ready for peak demand periods.",
    })
  }

  // Rule 6: Peak demand warning
  const hour = new Date().getHours()
  if (hour >= 17 && hour < 22 && battery < 50) {
    alerts.push({
      type: "warning",
      icon: "alert",
      message: "Evening peak demand period. Battery SOC below 50%. Monitor energy usage.",
    })
  }

  // Render alerts
  const container = document.getElementById("alertsContainer")
  container.innerHTML = alerts
    .map(
      (alert) => `
        <div class="alert ${alert.type}">
            ${getAlertIcon(alert.type)}
            <span>${alert.message}</span>
        </div>
    `,
    )
    .join("")
}

/**
 * Returns SVG icon for alert type
 */
function getAlertIcon(type) {
  const icons = {
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    success:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    warning:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    error:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
  }
  return icons[type] || icons.info
}

/**
 * Updates all charts with current data
 */
function updateCharts() {
  updateSolarChart()
  updateWindChart()
  updateBatteryChart()
  updateEnergyMixChart()
}

/**
 * Updates the solar vs demand line chart
 */
function updateSolarChart() {
  if (!charts.solar) return

  charts.solar.data.labels = state.history.timestamps
  charts.solar.data.datasets[0].data = state.history.solar
  charts.solar.data.datasets[1].data = state.history.demand
  charts.solar.update("none") // 'none' mode for better performance
}

/**
 * Updates the wind vs demand line chart
 */
function updateWindChart() {
  if (!charts.wind) return

  charts.wind.data.labels = state.history.timestamps
  charts.wind.data.datasets[0].data = state.history.wind
  charts.wind.data.datasets[1].data = state.history.demand
  charts.wind.update("none")
}

/**
 * Updates the battery SOC bar chart
 */
function updateBatteryChart() {
  if (!charts.battery) return

  const soc = state.currentData.battery
  charts.battery.data.datasets[0].data = [soc]

  // Change color based on SOC level
  if (soc < 20) {
    charts.battery.data.datasets[0].backgroundColor = "rgba(239, 68, 68, 0.8)"
  } else if (soc < 50) {
    charts.battery.data.datasets[0].backgroundColor = "rgba(245, 158, 11, 0.8)"
  } else {
    charts.battery.data.datasets[0].backgroundColor = "rgba(16, 185, 129, 0.8)"
  }

  charts.battery.update("none")
}

/**
 * Updates the energy mix pie chart
 */
function updateEnergyMixChart() {
  if (!charts.energyMix) return

  const { solar, wind, grid } = state.currentData

  // Only show positive grid import in the mix
  const gridImport = Math.max(0, grid)

  charts.energyMix.data.datasets[0].data = [solar, wind, gridImport]
  charts.energyMix.update("none")
}

/**
 * Updates the reports page with cumulative totals
 */
function updateReports() {
  document.getElementById("totalSolar").textContent = `${state.totals.solar.toFixed(2)} kWh`
  document.getElementById("totalWind").textContent = `${state.totals.wind.toFixed(2)} kWh`
  document.getElementById("totalDemand").textContent = `${state.totals.demand.toFixed(2)} kWh`
  document.getElementById("totalGrid").textContent = `${state.totals.grid.toFixed(2)} kWh`
}

// ============================================
// CHART INITIALIZATION
// ============================================

/**
 * Initializes all Chart.js charts
 */
function initializeCharts() {
  // Get theme colors
  const isDark = document.documentElement.getAttribute("data-theme") === "dark"
  const textColor = isDark ? "#f1f5f9" : "#1a1a1a"
  const gridColor = isDark ? "#334155" : "#e5e7eb"

  // Common chart options
  const commonOptions = {
    responsive: true,
    maintainAspectRatio: true,
    plugins: {
      legend: {
        labels: {
          color: textColor,
          font: {
            size: 12,
          },
        },
      },
    },
    scales: {
      y: {
        ticks: { color: textColor },
        grid: { color: gridColor },
      },
      x: {
        ticks: { color: textColor },
        grid: { color: gridColor },
      },
    },
  }

  // Solar vs Demand Chart
  const solarCtx = document.getElementById("solarChart").getContext("2d")
  charts.solar = new Chart(solarCtx, {
    type: "line",
    data: {
      labels: state.history.timestamps,
      datasets: [
        {
          label: "Solar Generation (kW)",
          data: state.history.solar,
          borderColor: "rgba(245, 158, 11, 1)",
          backgroundColor: "rgba(245, 158, 11, 0.1)",
          tension: 0.4,
          fill: true,
        },
        {
          label: "Demand (kW)",
          data: state.history.demand,
          borderColor: "rgba(139, 92, 246, 1)",
          backgroundColor: "rgba(139, 92, 246, 0.1)",
          tension: 0.4,
          fill: true,
        },
      ],
    },
    options: commonOptions,
  })

  // Wind vs Demand Chart
  const windCtx = document.getElementById("windChart").getContext("2d")
  charts.wind = new Chart(windCtx, {
    type: "line",
    data: {
      labels: state.history.timestamps,
      datasets: [
        {
          label: "Wind Generation (kW)",
          data: state.history.wind,
          borderColor: "rgba(59, 130, 246, 1)",
          backgroundColor: "rgba(59, 130, 246, 0.1)",
          tension: 0.4,
          fill: true,
        },
        {
          label: "Demand (kW)",
          data: state.history.demand,
          borderColor: "rgba(139, 92, 246, 1)",
          backgroundColor: "rgba(139, 92, 246, 0.1)",
          tension: 0.4,
          fill: true,
        },
      ],
    },
    options: commonOptions,
  })

  // Battery SOC Chart
  const batteryCtx = document.getElementById("batteryChart").getContext("2d")
  charts.battery = new Chart(batteryCtx, {
    type: "bar",
    data: {
      labels: ["Battery SOC"],
      datasets: [
        {
          label: "State of Charge (%)",
          data: [state.currentData.battery],
          backgroundColor: "rgba(16, 185, 129, 0.8)",
          borderColor: "rgba(16, 185, 129, 1)",
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: {
          display: false,
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          max: 100,
          ticks: {
            color: textColor,
            callback: (value) => value + "%",
          },
          grid: { color: gridColor },
        },
        x: {
          ticks: { color: textColor },
          grid: { display: false },
        },
      },
    },
  })

  // Energy Mix Pie Chart
  const energyMixCtx = document.getElementById("energyMixChart").getContext("2d")
  charts.energyMix = new Chart(energyMixCtx, {
    type: "pie",
    data: {
      labels: ["Solar", "Wind", "Grid"],
      datasets: [
        {
          data: [0, 0, 0],
          backgroundColor: ["rgba(245, 158, 11, 0.8)", "rgba(59, 130, 246, 0.8)", "rgba(139, 92, 246, 0.8)"],
          borderColor: ["rgba(245, 158, 11, 1)", "rgba(59, 130, 246, 1)", "rgba(139, 92, 246, 1)"],
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            color: textColor,
            font: {
              size: 12,
            },
          },
        },
      },
    },
  })
}

// ============================================
// EVENT HANDLERS
// ============================================

/**
 * Handles theme toggle between light and dark mode
 */
function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute("data-theme")
  const newTheme = currentTheme === "dark" ? "light" : "dark"
  document.documentElement.setAttribute("data-theme", newTheme)
  localStorage.setItem("theme", newTheme)

  // Reinitialize charts with new theme colors
  destroyCharts()
  initializeCharts()
  updateCharts()
}

/**
 * Destroys all chart instances
 */
function destroyCharts() {
  Object.values(charts).forEach((chart) => {
    if (chart) chart.destroy()
  })
}

/**
 * Handles navigation between pages
 */
function navigateTo(pageName) {
  // Update active nav link
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.classList.remove("active")
  })
  event.target.classList.add("active")

  // Show selected page
  document.querySelectorAll(".page").forEach((page) => {
    page.classList.remove("active")
  })
  document.getElementById(`${pageName}Page`).classList.add("active")
}

/**
 * Downloads CSV report of current session data
 */
function downloadCSV() {
  const { totals } = state
  const timestamp = new Date().toISOString()

  const csvContent = [
    ["Hybrid Renewable Energy Dashboard - Session Report"],
    ["Generated:", timestamp],
    [""],
    ["Metric", "Value (kWh)"],
    ["Total Solar Generated", totals.solar.toFixed(2)],
    ["Total Wind Generated", totals.wind.toFixed(2)],
    ["Total Demand", totals.demand.toFixed(2)],
    ["Total Grid Import/Export", totals.grid.toFixed(2)],
    [""],
    ["Current Status"],
    ["Solar Generation (kW)", state.currentData.solar.toFixed(2)],
    ["Wind Generation (kW)", state.currentData.wind.toFixed(2)],
    ["Battery SOC (%)", state.currentData.battery.toFixed(2)],
    ["Grid Status (kW)", state.currentData.grid.toFixed(2)],
    ["Demand (kW)", state.currentData.demand.toFixed(2)],
  ]
    .map((row) => row.join(","))
    .join("\n")

  const blob = new Blob([csvContent], { type: "text/csv" })
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `energy-report-${Date.now()}.csv`
  a.click()
  window.URL.revokeObjectURL(url)
}

/**
 * Saves settings from the settings page
 */
function saveSettings() {
  const updateInterval = Number.parseInt(document.getElementById("updateInterval").value)
  const maxSolar = Number.parseInt(document.getElementById("maxSolar").value)
  const maxWind = Number.parseInt(document.getElementById("maxWind").value)
  const batteryCapacity = Number.parseInt(document.getElementById("batteryCapacity").value)

  // Update config
  config.updateInterval = updateInterval * 1000
  config.maxSolar = maxSolar
  config.maxWind = maxWind
  config.batteryCapacity = batteryCapacity

  // Restart simulation with new settings
  clearInterval(window.simulationInterval)
  window.simulationInterval = setInterval(updateSimulation, config.updateInterval)

  alert("Settings saved successfully!")
}

// ============================================
// INITIALIZATION
// ============================================

/**
 * Initializes the application on page load
 */
function initialize() {
  // Load saved theme
  const savedTheme = localStorage.getItem("theme") || "light"
  document.documentElement.setAttribute("data-theme", savedTheme)

  // Initialize charts
  initializeCharts()

  // Set up event listeners
  document.getElementById("themeToggle").addEventListener("click", toggleTheme)

  document.querySelectorAll(".nav-link").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault()
      const page = e.target.getAttribute("data-page")
      navigateTo(page)
    })
  })

  document.getElementById("downloadCsv").addEventListener("click", downloadCSV)
  document.getElementById("saveSettings").addEventListener("click", saveSettings)

  // Start simulation
  updateSimulation() // Initial update
  window.simulationInterval = setInterval(updateSimulation, config.updateInterval)

  console.log("Hybrid Renewable Energy Dashboard initialized successfully!")
}

// Start the application when DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initialize)
} else {
  initialize()
}

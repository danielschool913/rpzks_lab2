const SPEED_OF_LIGHT = 300000;
const MAX_RANGE = 200;

// 360 slots for each degree, holds all hits per angle
let radarHits = Array.from({ length: 360 }, () => []);

// background glow layer
const glowTrace = {
    type: 'scatterpolar',
    r: [], theta: [],
    mode: 'markers',
    marker: {
        color: [],
        colorscale: [[0, '#00cc00'], [0.5, '#88ff44'], [1, '#ffffff']],
        cmin: 0, cmax: 1,
        size: 28,
        opacity: 0.15
    }
};

// actual dot on top
const echoTrace = {
    type: 'scatterpolar',
    r: [], theta: [],
    mode: 'markers',
    marker: {
        color: [],
        colorscale: [[0, '#00dd00'], [0.5, '#aaff44'], [1, '#ffffff']],
        cmin: 0, cmax: 1,
        size: 16,
        opacity: 0.95
    }
};

const layout = {
    paper_bgcolor: '#111',
    plot_bgcolor: '#111',
    font: { color: '#0f0', family: 'monospace' },
    polar: {
        bgcolor: '#111',
        radialaxis: {
            visible: true,
            range: [0, MAX_RANGE],
            color: '#333',
            gridcolor: '#333',
            tickfont: { color: '#0f0' },
            ticksuffix: ' km'
        },
        angularaxis: {
            direction: 'clockwise',
            color: '#333',
            gridcolor: '#333',
            tickfont: { color: '#0f0' }
        }
    },
    showlegend: false,
    margin: { t: 20, b: 20, l: 20, r: 20 }
};

Plotly.newPlot('radar-chart', [glowTrace, echoTrace], layout);

// flatten all hits into arrays plotly can use
function getEchoArrays() {
    const r = [], theta = [], colors = [];
    for (let angle = 0; angle < 360; angle++) {
        for (const hit of radarHits[angle]) {
            r.push(hit.r);
            theta.push(angle);
            colors.push(hit.power);
        }
    }
    return { r, theta, colors };
}

// only redraw when somthing changed, rAF keeps it smooth
let dirty = false;

function renderLoop() {
    if (dirty) {
        const { r, theta, colors } = getEchoArrays();
        Plotly.restyle('radar-chart', { r: [r], theta: [theta], 'marker.color': [colors] }, [0, 1]);
        dirty = false;
    }
    requestAnimationFrame(renderLoop);
}
requestAnimationFrame(renderLoop);

const socket = new WebSocket('ws://localhost:4000');

socket.onopen = () => console.log('connected to radar');

socket.onmessage = (event) => {
    const data = JSON.parse(event.data);

    // round the angle so decimals dont break the array index
    // this happends when measurementsPerRotation is not 360
    const angle = Math.round(data.scanAngle) % 360;

    radarHits[angle] = [];

    if (data.echoResponses && data.echoResponses.length > 0) {
        for (const echo of data.echoResponses) {
            // R = c*t/2, gives us km
            const distanceKm = (SPEED_OF_LIGHT * echo.time) / 2;
            radarHits[angle].push({ r: distanceKm, power: echo.power });
        }
    }

    dirty = true;
};

socket.onclose = () => console.log('connection closed');
socket.onerror = (err) => console.error('websocket error:', err);

function updateConfig() {
    const config = {
        measurementsPerRotation: parseInt(document.getElementById('mpr').value),
        rotationSpeed: parseInt(document.getElementById('rs').value),
        targetSpeed: parseInt(document.getElementById('ts').value)
    };
    const status = document.getElementById('status');

    // wipe stored hits so stale data dosnt linger after config change
    radarHits = Array.from({ length: 360 }, () => []);

    fetch('http://localhost:4000/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
    })
    .then(res => {
        status.textContent = res.ok ? 'Config applied.' : 'Error: ' + res.status;
        status.style.color = res.ok ? '#0f0' : '#f00';
    })
    .catch(() => {
        status.textContent = 'Request failed.';
        status.style.color = '#f00';
    });
}

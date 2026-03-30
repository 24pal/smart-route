// Grid Size and State
const ROWS = 20;
const COLS = 20;

// Grid data representation
// 0: free, 1: wall, 3: traffic
let gridData = [];

// Node tracking
let startNode = { r: 9, c: 4 };   // Default start
let goalNode = { r: 9, c: 15 };   // Default empty

// Interaction State
let currentMode = 'wall';
let isDrawing = false;
let isAnimating = false;

// DOM Elements
const gridContainer = document.getElementById('grid-container');
const toggles = document.querySelectorAll('.toggle-btn');
const btnFindRoute = document.getElementById('btn-find-route');
const btnReset = document.getElementById('btn-reset');
const btnClearPath = document.getElementById('btn-clear-path');
const slider = document.getElementById('speed');
const selAlgorithm = document.getElementById('algorithm');

const elCost = document.getElementById('out-cost');
const elLength = document.getElementById('out-length');
const elTime = document.getElementById('out-time');

// Initialize grid on load
function initGrid() {
    gridContainer.style.gridTemplateColumns = `repeat(${COLS}, auto)`;
    gridContainer.innerHTML = '';
    gridData = [];

    for (let r = 0; r < ROWS; r++) {
        const rowData = [];
        for (let c = 0; c < COLS; c++) {
            rowData.push(0); // free
            const cell = document.createElement('div');
            cell.classList.add('cell');
            cell.dataset.r = r;
            cell.dataset.c = c;
            
            // Set defaults
            if (r === startNode.r && c === startNode.c) {
                cell.classList.add('start');
            } else if (r === goalNode.r && c === goalNode.c) {
                cell.classList.add('goal');
            }

            // Mouse Events for drawing
            cell.addEventListener('mousedown', (e) => handleCellInteraction(e, r, c, true));
            cell.addEventListener('mouseenter', (e) => handleCellInteraction(e, r, c, false));
            
            gridContainer.appendChild(cell);
        }
        gridData.push(rowData);
    }

    gridContainer.addEventListener('mouseup', () => { isDrawing = false; });
    gridContainer.addEventListener('mouseleave', () => { isDrawing = false; });
}

function getCell(r, c) {
    return gridContainer.children[r * COLS + c];
}

function handleCellInteraction(e, r, c, isClick) {
    if (isAnimating) return; // Ignore during animation
    
    if (isClick) {
        isDrawing = true;
    }

    if (!isDrawing) return;

    // Cannot overwrite start/goal nodes
    const isStart = (r === startNode.r && c === startNode.c);
    const isGoal = (r === goalNode.r && c === goalNode.c);

    const cell = getCell(r, c);

    if (currentMode === 'start') {
        if (!isGoal && isClick) { 
            getCell(startNode.r, startNode.c).classList.remove('start');
            startNode = { r, c };
            cell.classList.remove('wall', 'traffic', 'visited', 'path');
            cell.classList.add('start');
            gridData[r][c] = 0;
            clearPathsAndResetMetrics();
        }
    } else if (currentMode === 'hospital') {
        if (!isStart && isClick) { 
            getCell(goalNode.r, goalNode.c).classList.remove('goal');
            goalNode = { r, c };
            cell.classList.remove('wall', 'traffic', 'visited', 'path');
            cell.classList.add('goal');
            gridData[r][c] = 0;
            clearPathsAndResetMetrics();
        }
    } else if (currentMode === 'wall') {
        if (!isStart && !isGoal) {
            cell.className = 'cell wall'; 
            gridData[r][c] = 1;
        }
    } else if (currentMode === 'traffic') {
        if (!isStart && !isGoal) {
            cell.className = 'cell traffic';
            gridData[r][c] = 3;
        }
    } else if (currentMode === 'erase') {
        if (!isStart && !isGoal) {
            cell.className = 'cell';
            gridData[r][c] = 0;
        }
    }
}

// Mode Buttons Logic
toggles.forEach(btn => {
    btn.addEventListener('click', () => {
        toggles.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentMode = btn.dataset.mode;
    });
});

function getDelay() {
    const val = parseInt(slider.value);
    return Math.max(1, 100 - val); 
}

function clearPathsAndResetMetrics() {
    document.querySelectorAll('.cell.visited, .cell.path').forEach(cell => {
        cell.classList.remove('visited', 'path');
    });
    elCost.innerText = '-';
    elLength.innerText = '-';
    elTime.innerText = '-';
}

function fullReset() {
    if (isAnimating) return;
    initGrid();
    clearPathsAndResetMetrics();
}

async function animateVisited(visitedArray) {
    const delayMs = getDelay();
    for (let i = 0; i < visitedArray.length; i++) {
        const [r, c] = visitedArray[i];
        
        if ((r === startNode.r && c === startNode.c) || (r === goalNode.r && c === goalNode.c)) {
            continue;
        }
        
        const cell = getCell(r, c);
        cell.classList.add('visited');

        if (delayMs > 2 || i % 5 === 0) {
            await sleep(delayMs);
        }
    }
}

async function animatePath(pathArray) {
    const delayMs = getDelay() * 2; 
    for (let i = 0; i < pathArray.length; i++) {
        const [r, c] = pathArray[i];
        
        if ((r === startNode.r && c === startNode.c) || (r === goalNode.r && c === goalNode.c)) {
            continue;
        }
        
        const cell = getCell(r, c);
        cell.classList.remove('visited');
        cell.classList.add('path');
        
        await sleep(delayMs);
    }
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// -------------------------------------------------------------
// AI PATHFINDING ALGORITHMS (PURE JS IMPLEMENTATION)
// -------------------------------------------------------------

// Lightweight MinHeap for Priority Queue (UCS & A*)
class MinHeap {
    constructor() {
        this.heap = [];
    }
    push(val) { // val: { priority, cost, node: [r,c] }
        this.heap.push(val);
        this.bubbleUp();
    }
    pop() {
        if (this.heap.length === 1) return this.heap.pop();
        const top = this.heap[0];
        this.heap[0] = this.heap.pop();
        this.sinkDown(0);
        return top;
    }
    isEmpty() {
        return this.heap.length === 0;
    }
    bubbleUp() {
        let idx = this.heap.length - 1;
        const element = this.heap[idx];
        while (idx > 0) {
            let parentIdx = Math.floor((idx - 1) / 2);
            let parent = this.heap[parentIdx];
            if (element.priority >= parent.priority) break;
            this.heap[idx] = parent;
            this.heap[parentIdx] = element;
            idx = parentIdx;
        }
    }
    sinkDown(idx) {
        const length = this.heap.length;
        const element = this.heap[idx];
        while (true) {
            let leftChildIdx = 2 * idx + 1;
            let rightChildIdx = 2 * idx + 2;
            let leftChild, rightChild;
            let swap = null;

            if (leftChildIdx < length) {
                leftChild = this.heap[leftChildIdx];
                if (leftChild.priority < element.priority) swap = leftChildIdx;
            }
            if (rightChildIdx < length) {
                rightChild = this.heap[rightChildIdx];
                if ((swap === null && rightChild.priority < element.priority) || 
                    (swap !== null && rightChild.priority < leftChild.priority)) {
                    swap = rightChildIdx;
                }
            }
            if (swap === null) break;
            this.heap[idx] = this.heap[swap];
            this.heap[swap] = element;
            idx = swap;
        }
    }
}

function getCost(r, c) {
    const val = gridData[r][c];
    if (val === 3) return 3;
    if (val === 0) return 1;
    return 1;
}

function getNeighbors(r, c) {
    const neighbors = [];
    const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (let [dr, dc] of directions) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
            if (gridData[nr][nc] !== 1) { // 1 is wall
                neighbors.push([nr, nc]);
            }
        }
    }
    return neighbors;
}

function manhattanDistance(a, b) {
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
}

function hashNode(r, c) {
    return `${r},${c}`;
}

function parseNode(hash) {
    const parts = hash.split(',');
    return [parseInt(parts[0]), parseInt(parts[1])];
}

function buildResult(startNode, goalNode, visitedTree, visitedOrder, isBFS) {
    const startHash = hashNode(...startNode);
    const goalHash = hashNode(...goalNode);
    
    let path = [];
    let currentHash = goalHash;
    let cost = 0;

    if (visitedTree[goalHash] !== undefined || startHash === goalHash) {
        while (currentHash !== startHash && currentHash !== null) {
            const node = parseNode(currentHash);
            path.push(node);
            
            if (isBFS) {
                cost += 1;
            } else {
                cost += getCost(...node);
            }
            currentHash = visitedTree[currentHash];
        }
        path.push(parseNode(startHash));
        path.reverse();
    } else {
        return { path: [], visited: visitedOrder, cost: 0 };
    }

    return { path, visited: visitedOrder, cost };
}

function solveBFS(start, goal) {
    const queue = [start];
    const visitedTree = {};
    const visitedOrder = [];
    
    const startHash = hashNode(...start);
    visitedTree[startHash] = null;
    
    while (queue.length > 0) {
        const current = queue.shift();
        visitedOrder.push(current);
        
        if (current[0] === goal[0] && current[1] === goal[1]) break;
        
        const neighbors = getNeighbors(...current);
        for (let next of neighbors) {
            const nextHash = hashNode(...next);
            if (visitedTree[nextHash] === undefined) {
                visitedTree[nextHash] = hashNode(...current);
                queue.push(next);
            }
        }
    }
    return buildResult(start, goal, visitedTree, visitedOrder, true);
}

function solveUCS(start, goal) {
    const pq = new MinHeap();
    pq.push({ priority: 0, cost: 0, node: start });
    
    const visitedTree = {};
    const costs = {};
    const visitedOrder = [];
    const visitedSet = new Set();
    
    const startHash = hashNode(...start);
    visitedTree[startHash] = null;
    costs[startHash] = 0;
    
    while (!pq.isEmpty()) {
        const currentData = pq.pop();
        const currentCost = currentData.cost;
        const current = currentData.node;
        const currentHash = hashNode(...current);
        
        if (visitedSet.has(currentHash)) continue;
        visitedSet.add(currentHash);
        visitedOrder.push(current);
        
        if (current[0] === goal[0] && current[1] === goal[1]) break;
        
        const neighbors = getNeighbors(...current);
        for (let next of neighbors) {
            const nextHash = hashNode(...next);
            const newCost = currentCost + getCost(...next);
            
            if (costs[nextHash] === undefined || newCost < costs[nextHash]) {
                costs[nextHash] = newCost;
                visitedTree[nextHash] = currentHash;
                pq.push({ priority: newCost, cost: newCost, node: next });
            }
        }
    }
    return buildResult(start, goal, visitedTree, visitedOrder, false);
}

function solveAStar(start, goal) {
    const pq = new MinHeap();
    const initialH = manhattanDistance(start, goal);
    pq.push({ priority: initialH, cost: 0, node: start });
    
    const visitedTree = {};
    const costs = {};
    const visitedOrder = [];
    const visitedSet = new Set();
    
    const startHash = hashNode(...start);
    visitedTree[startHash] = null;
    costs[startHash] = 0;
    
    while (!pq.isEmpty()) {
        const currentData = pq.pop();
        const currentCost = currentData.cost;
        const current = currentData.node;
        const currentHash = hashNode(...current);
        
        if (visitedSet.has(currentHash)) continue;
        visitedSet.add(currentHash);
        visitedOrder.push(current);
        
        if (current[0] === goal[0] && current[1] === goal[1]) break;
        
        const neighbors = getNeighbors(...current);
        for (let next of neighbors) {
            const nextHash = hashNode(...next);
            const newCost = currentCost + getCost(...next);
            
            if (costs[nextHash] === undefined || newCost < costs[nextHash]) {
                costs[nextHash] = newCost;
                visitedTree[nextHash] = currentHash;
                const priority = newCost + manhattanDistance(next, goal);
                pq.push({ priority: priority, cost: newCost, node: next });
            }
        }
    }
    return buildResult(start, goal, visitedTree, visitedOrder, false);
}

// -------------------------------------------------------------
// EVENT HANDLERS
// -------------------------------------------------------------

async function findRoute() {
    if (isAnimating) return;
    
    clearPathsAndResetMetrics();
    
    const start = [startNode.r, startNode.c];
    const goal = [goalNode.r, goalNode.c];
    const algorithm = selAlgorithm.value;

    isAnimating = true;
    btnFindRoute.disabled = true;
    btnFindRoute.innerText = "Searching...";

    // Calculate Route locally
    const t0 = performance.now();
    let result;
    if (algorithm === 'bfs') {
        result = solveBFS(start, goal);
    } else if (algorithm === 'ucs') {
        result = solveUCS(start, goal);
    } else if (algorithm === 'astar') {
        result = solveAStar(start, goal);
    }
    const t1 = performance.now();
    
    const executionTimeMs = (t1 - t0).toFixed(2);
    elTime.innerText = `${executionTimeMs} ms`;

    if (result.path.length === 0 && result.visited.length > 0) {
        // Path not found
        await animateVisited(result.visited);
        elCost.innerText = "No Path";
        elLength.innerText = "No Path";
    } else if (result.path.length > 0) {
        // Path found
        await animateVisited(result.visited);
        await animatePath(result.path);
        
        elCost.innerText = result.cost;
        elLength.innerText = result.path.length;
    }

    isAnimating = false;
    btnFindRoute.disabled = false;
    btnFindRoute.innerText = "Find Route";
}

// Bind events
btnFindRoute.addEventListener('click', findRoute);
btnReset.addEventListener('click', fullReset);
btnClearPath.addEventListener('click', clearPathsAndResetMetrics);

// Init on boot
document.addEventListener('DOMContentLoaded', () => {
    initGrid();
});

#!/usr/bin/env node
/**
 * Rail Trail Database Updater
 * Scrapes TrailLink.com for New England rail trails
 * Run manually or via GitHub Actions
 */

const fs = require('fs');
const path = require('path');

const STATES = ['ct', 'me', 'ma', 'nh', 'ri', 'vt'];
const STATE_NAMES = { ct: 'CT', me: 'ME', ma: 'MA', nh: 'NH', ri: 'RI', vt: 'VT' };
const BASE_URL = 'https://www.traillink.com';
const OUTPUT_FILE = path.join(__dirname, '..', 'data', 'rail_trails.json');

// Rate limiting - be nice to TrailLink
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function fetchWithRetry(url, retries = 3) {
    for (let i = 0; i < retries; i++) {
        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'NEEBikeTrailBot/1.0 (https://sparkbot207-del.github.io/ne-ebike-pev/; trail database updates)',
                    'Accept': 'text/html,application/xhtml+xml',
                }
            });
            if (response.ok) {
                return await response.text();
            }
            console.log(`  Retry ${i + 1}/${retries} for ${url} (status: ${response.status})`);
        } catch (e) {
            console.log(`  Retry ${i + 1}/${retries} for ${url} (error: ${e.message})`);
        }
        await delay(2000);
    }
    return null;
}

// Simple HTML parsing without external dependencies
function extractText(html, startMarker, endMarker) {
    const startIdx = html.indexOf(startMarker);
    if (startIdx === -1) return null;
    const afterStart = startIdx + startMarker.length;
    const endIdx = html.indexOf(endMarker, afterStart);
    if (endIdx === -1) return null;
    return html.substring(afterStart, endIdx).trim();
}

function extractTrailLinks(html) {
    const trails = [];
    const regex = /href="(\/trail\/[^"]+)"/g;
    let match;
    const seen = new Set();
    
    while ((match = regex.exec(html)) !== null) {
        let trailPath = match[1];
        // Strip URL fragments (#section) so /trail/foo/ and /trail/foo/#reviews aren't treated as separate trails
        trailPath = trailPath.split('#')[0];
        // Normalize trailing slash
        if (!trailPath.endsWith('/')) trailPath += '/';
        if (!seen.has(trailPath) && !trailPath.includes('/map') && !trailPath.includes('/photos')) {
            seen.add(trailPath);
            trails.push(BASE_URL + trailPath);
        }
    }
    return trails;
}

function parseTrailPage(html, url, state) {
    const trail = {
        name: '',
        state: STATE_NAMES[state] || state.toUpperCase(),
        length: 0,
        surface: '',
        description: '',
        lat: null,
        lng: null,
        cities: '',
        url: url,
        rating: null
    };
    
    // Extract name from title
    const titleMatch = html.match(/<h1[^>]*>([^<]+)</);
    if (titleMatch) {
        trail.name = titleMatch[1].trim().replace(/\s+Trail$/i, ' Trail');
    }
    
    // Extract length - prefer the meta description "spans X.X" or explicit Length field
    // Avoid matching promo text like "40,000 miles of trail maps"
    const descForLength = html.match(/meta name="description" content="[^"]*?spans\s+(\d+\.?\d*)/i);
    const lengthField = html.match(/Length[:\s]+(\d+\.?\d*)/i);
    const lengthMatch = descForLength || lengthField || 
                        html.match(/(?<![,\d])(\d+\.?\d*)\s*mi(?:les?)?/i);
    if (lengthMatch && parseFloat(lengthMatch[1]) > 0) {
        trail.length = parseFloat(lengthMatch[1]);
    }
    
    // Extract surface type
    const surfaceMatch = html.match(/Surface[:\s]+([^<\n]+)/i) ||
                         html.match(/(Asphalt|Crushed Stone|Gravel|Dirt|Ballast|Concrete|Boardwalk)(?:[,\s]|<)/i);
    if (surfaceMatch) {
        trail.surface = surfaceMatch[1].trim().replace(/<[^>]+>/g, '');
    }
    
    // Extract description from meta or first paragraph
    const descMatch = html.match(/meta name="description" content="([^"]+)"/) ||
                      html.match(/<p[^>]*class="[^"]*description[^"]*"[^>]*>([^<]+)</);
    if (descMatch) {
        trail.description = descMatch[1].trim().substring(0, 300);
    }
    
    // Extract rating — TrailLink uses itemprop="ratingValue" and aggregate patterns
    const ratingMatch = html.match(/itemprop="ratingValue"[^>]*>([\d.]+)/) ||
                        html.match(/ratingValue["\s:]+"?([\d.]+)"?/i) ||
                        html.match(/([\d.]+)\s*(?:out of 5|\/5)/i) ||
                        html.match(/averageRating["\s:]+"?([\d.]+)"?/i);
    if (ratingMatch) {
        const r = parseFloat(ratingMatch[1]);
        // Sanity check: rating must be 0-5
        if (r >= 0 && r <= 5) trail.rating = r;
    }
    
    // Extract cities/endpoints
    const citiesMatch = html.match(/(?:from|between)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:to|and)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i);
    if (citiesMatch) {
        trail.cities = `${citiesMatch[1]} to ${citiesMatch[2]}`;
    }
    
    return trail;
}

async function scrapeState(state) {
    console.log(`\nScraping ${state.toUpperCase()}...`);
    const trails = [];
    
    // Get the state trail listing page
    const listUrl = `${BASE_URL}/stateactivity/${state}-bike-trails/`;
    const listHtml = await fetchWithRetry(listUrl);
    
    if (!listHtml) {
        console.log(`  Failed to fetch listing for ${state}`);
        return trails;
    }
    
    // Extract trail URLs
    const trailUrls = extractTrailLinks(listHtml);
    console.log(`  Found ${trailUrls.length} trail links`);
    
    // Fetch each trail page
    for (const url of trailUrls) {
        await delay(500); // Be nice to the server
        
        const trailHtml = await fetchWithRetry(url);
        if (!trailHtml) continue;
        
        const trail = parseTrailPage(trailHtml, url, state);
        
        // Validate - need at least name and some length
        if (trail.name && trail.length > 0) {
            trails.push(trail);
            console.log(`  ✓ ${trail.name} (${trail.length} mi)`);
        }
    }
    
    return trails;
}

// A scraped map center is not a trail location. Only publish reviewed pins.
function key(url) {
    return url.split(/[?#]/)[0].replace(/\/+$/, '');
}

function mergeTrails(previous, incoming) {
    const byUrl = new Map();
    for (const trail of previous) {
        if (!trail.url || !Number.isFinite(trail.lat) || !Number.isFinite(trail.lng) ||
            trail.lat < 41 || trail.lat > 47.6 || trail.lng < -73.8 || trail.lng > -66.8 ||
            byUrl.has(key(trail.url))) {
            throw new Error('Review duplicate or invalid trail before updating: ' + trail.name);
        }
        byUrl.set(key(trail.url), trail);
    }
    const refreshed = new Set();
    for (const trail of incoming) {
        const id = key(trail.url);
        if (refreshed.has(id)) continue;
        const pin = byUrl.get(id);
        if (!pin) {
            console.warn('Needs manual location review:', trail.name, trail.url);
            continue;
        }
        refreshed.add(id);
        // Keep the reviewed location and identity even when a trail spans states.
        byUrl.set(id, { ...pin, length: trail.length, description: trail.description || pin.description,
            rating: trail.rating ?? pin.rating });
    }
    if (!refreshed.size) throw new Error('No matching trails. Original data unchanged.');
    return Array.from(byUrl.values()).sort((a,b) => a.name.localeCompare(b.name));
}

async function main() {
    const data = JSON.parse(fs.readFileSync(OUTPUT_FILE, 'utf8'));
    const incoming = [];
    for (const state of STATES) {
        incoming.push(...await scrapeState(state));
        await delay(1000);
    }
    data.trails = mergeTrails(data.trails, incoming);
    data.metadata.generated = new Date().toISOString().slice(0, 10);
    data.metadata.total_trails = data.trails.length;
    data.metadata.total_miles = Number(data.trails.reduce((sum,t) => sum + t.length, 0).toFixed(1));
    fs.writeFileSync(OUTPUT_FILE + '.tmp', JSON.stringify(data, null, 2) + '\n');
    fs.renameSync(OUTPUT_FILE + '.tmp', OUTPUT_FILE);
}

main().catch(err => {
    console.error(err);
    process.exitCode = 1;
});

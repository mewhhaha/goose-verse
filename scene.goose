// Lake track. Distances are metres. p is native scroll progress in [0, 1].
import math;
fn rise(p: f64) -> f64 { return p * p * (3.0 - 2.0 * p); }
fn azimuth(p: f64) -> f64 { return -0.57 + 1.70 * rise(p); }
fn range_at(p: f64, aspect: f64) -> f64 {
    var d = 6.96 - 1.33 * sin(3.141593 * p) + 1.15 * p * p;
    if aspect < 0.91 { d += (4.4 + 3.6 * sin(p * 3.141593)) * (0.91 - aspect); }
    return d;
}
export fn swim_x(p: f64) -> f64 { return 3.2 - 8.7 * p; }
export fn swim_z(p: f64) -> f64 { return 0.46 * sin(4.1 * p); }
export fn bob(p: f64) -> f64 { return 0.035 * sin(p * 26.0); }
export fn yaw(p: f64) -> f64 { return 0.21 * cos(p * 4.1); }
export fn head(p: f64) -> f64 { return 0.09 + 0.34 * sin(p * 6.1) + 0.99 * p * p * p; }
export fn tilt(p: f64) -> f64 { return -0.06 + 0.10 * sin(p * 13.0); }
export fn flutter(p: f64) -> f64 { return 0.18 * sin(p * 31.0); }
export fn camera_x(p: f64, a: f64) -> f64 {
    return swim_x(p) + range_at(p, a) * sin(azimuth(p));
}
export fn camera_z(p: f64, a: f64) -> f64 {
    return swim_z(p) + range_at(p, a) * cos(azimuth(p));
}
export fn camera_y(p: f64) -> f64 { return 1.45 + 0.64 * sin(6.28 * p) + 3.7 * p * p * p; }
export fn target_y(p: f64) -> f64 { return 1.46 - 0.45 * sin(2.63 * p); }
export fn bank(p: f64) -> f64 { return 0.049 * sin(p * 6.28); }
// Elevation of three jagged alpine ridges sampled in polar coordinates.
export fn ridge(a: f64, level: f64) -> f64 {
    let wave = sin(5.0 * a + level) + 0.45 * cos(17.0 * a - level) + 0.26 * sin(33.0 * a);
    return 4.3 + 3.2 * level + wave * (1.28 + 1.65 * level);
}
// Neck taper and wake widths. Renderer tessellates the sections.
export fn neck(u: f64) -> f64 { return 0.201 + 0.19 * (1.0-u) * (1.0-u) + 0.054*u*u; }
export fn wake(u: f64) -> f64 { return 0.56 + 0.28 * u + 0.045 * sin(6.6 * u); }

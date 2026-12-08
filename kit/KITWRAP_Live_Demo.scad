// ======================================================================
//  KITWRAP | LIVE DEMO MODEL  (OpenSCAD 2021.01 or newer)
//  Concept model of the two KITWRAP products: PENDANT and WRISTBAND.
//  All internal parts are representative modules (educational concept).
//  Verify every part against its datasheet before fabrication.
//
//  HOW TO DEMO:  open the Customizer (Window > Customizer),
//  press F5 for preview, then change the controls below.
//  For animation: View > Animate, FPS 20, Steps 120.
// ======================================================================

/* [1. San pham] */
product = "wristband"; // [wristband, pendant]

/* [2. Dieu khien khi trinh dien] */
// Auto animation (needs View > Animate): explode loop, turntable, or both
anim = "off"; // [off, explode, turntable, both]
// Manual explode (ignored while an explode animation is running)
explode_pct = 0; // [0:1:100]
// Cut the product open to see the inside
cutaway = "off"; // [off, half, quarter]
// Spotlight one part: the other parts are hidden and the shell becomes see-through
focus = "all"; // [all, ESP32-C3, MAX30102, MPU6050, Battery, Motor, TP4056, Switch]
// See-through shell (preview only)
shell_opacity = 100; // [10:5:100]

/* [3. Hieu ung] */
// BLE waves, heart-rate light, SOS glow (pulse while animating)
show_effects = true;
show_labels = true;
// Label colour for dark backgrounds
dark_background = false;
// Tiny text printed on the chips
chip_text = false;
quality = 32; // [16:8:64]

/* [Hidden] */
$fn = quality;
is_wrist     = product == "wristband";
anim_explode = (anim == "explode" || anim == "both");
anim_spin    = (anim == "turntable" || anim == "both");
f     = anim_explode ? 0.5 - 0.5*cos(360*$t) : explode_pct/100;
spin  = anim_spin ? 360*$t : 0;
pulse = 0.5 + 0.5*sin(360*$t*6);

shell_col = [0.055,0.065,0.085];
metal  = [0.68,0.72,0.78];
pcbcol = [0.025,0.26,0.13];
txt_col = dark_background ? [0.92,0.95,1.0] : [0.08,0.10,0.14];

// ---------- layout (mm). z = 0 is the top face of the shell floor ----------
ft = 0;  fb = -0.9;  cav_top = 14.8;
lid_t = is_wrist ? 2.5 : 1.0;
zt = cav_top + lid_t;
zshift = -(zt + fb)/2;
hr_x = -12;  mpu_x = is_wrist ? 9 : 0;  tp_x = -4.2;  bat_x = -4;  mot_x = 16;
drv = [14.5, -9];
z_hr = 1.9;  z_mpu = 0.6;  z_bat = 2.8;  z_tp = 8.0;  z_esp = 12.75;
d_lid = 55*f;  d_esp = 40*f;  d_tp = 26*f;  d_bat = 0;  d_mpu = -14*f;  d_hr = -24*f;
LX = 31;   // x position of the labels

echo(str("KITWRAP ", product, " prototype body: ",
         is_wrist ? "48 x 36 x " : "diameter 48 x ", zt - fb, " mm (built from off-the-shelf modules)"));

// ---------- primitives ----------
// Fast rounded box (hull of 8 spheres). Radius is clamped so thin parts never collapse.
module softbox(x,y,z,r=2) {
  rr = max(0.02, min(r, min(x, min(y, z))/2 - 0.02));
  hull() for (sx=[-1,1], sy=[-1,1], sz=[-1,1])
    translate([sx*(x/2-rr), sy*(y/2-rr), sz*(z/2-rr)]) sphere(r=rr, $fn=max(12, floor($fn/2)));
}
module txt(s,p,size=1.8,c=[0.9,0.93,1]) {
  if (chip_text) color(c) translate(p) linear_extrude(.16)
    text(s,size=size,halign="center",valign="center");
}
module pcb(x,y,t=1.2) {
  color(pcbcol) cube([x,y,t],center=true);
  for (yy=[-y/2+1.4:2.0:y/2-1.0]) color([.78,.58,.25]) {
    translate([-x/2+.35,yy,t/2+.03]) cube([.55,1.0,.07],center=true);
    translate([ x/2-.35,yy,t/2+.03]) cube([.55,1.0,.07],center=true);
  }
}
module chip(x,y,z,sx,sy,sz,c=[.08,.09,.11]) { color(c) translate([x,y,z]) softbox(sx,sy,sz,.25); }
module resistor(x,y,z,sx=1.2,sy=.65) {
  color([.78,.76,.68]) translate([x,y,z]) cube([sx,sy,.42],center=true);
  color(metal) for (dx=[-sx/2-.12, sx/2+.12]) translate([x+dx,y,z]) cube([.25,sy,.25],center=true);
}

// ---------- electronics ----------
// ESP32-C3 SuperMini, about 22.5 x 18 mm. Extents z -1.25 .. 1.75
module esp32() {
  pcb(22.5,18,1.2);
  color(metal) translate([0,10.0,.25]) softbox(9.2,3.8,3.0,.65);
  color([.07,.08,.10]) translate([0,12.0,.25]) cube([6.2,.12,1.35],center=true);
  color([.65,.68,.72]) translate([0,1.4,.95]) softbox(10.8,10.2,.8,.38);
  chip(0,1.4,1.48,6.8,6.8,.48);
  color([.88,.86,.78]) translate([0,-6.3,.78]) cube([6.3,3.0,.18],center=true);
  color([.85,.62,.25]) translate([0,-6.3,.91]) linear_extrude(.06)
    polygon([[-2.7,-1],[2.7,-1],[2.7,-.65],[-2.2,-.65],[-2.2,-.25],[2.2,-.25],[2.2,.15],
             [-2.7,.15],[-2.7,.55],[2.7,.55],[2.7,.9],[-2.7,.9]]);
  chip(-6,5.1,.82,2.5,2,.5); chip(6,5,.82,2,1.8,.5);
  chip(-6,-2.8,.82,2.1,1.7,.5); chip(6,-3.3,.82,2.2,1.8,.5);
  for (xx=[-4.6,-2.6,2.7,4.6], yy=[-4.4,6.1]) resistor(xx,yy,.85);
  for (yy=[-7,-5,-3,-1,1,3,5,7]) color([.82,.68,.39]) {
    translate([-10.7,yy,-.75]) cube([.7,1.25,.3],center=true);
    translate([ 10.7,yy,-.75]) cube([.7,1.25,.3],center=true);
  }
  txt("ESP32-C3",[0,1.3,1.78],1.5);
}
// MAX30102 breakout, about 14 x 14 mm. Optical face is +z. Extents z -0.6 .. 1.9
module max30102() {
  pcb(14,14,1.2);
  chip(0,1,1.0,5.6,3.8,1.5,[.045,.05,.065]);
  color([.7,.08,.08]) translate([-1.25,1,1.8]) cylinder(d=1.25,h=.12,center=true);
  color([.1,.22,.55]) translate([1.25,1,1.8]) cylinder(d=1.25,h=.12,center=true);
  resistor(-4.5,4.2,.85); resistor(4.5,4.2,.85);
  for (xx=[-5.2,-1.7,1.7,5.2]) color([.82,.68,.39]) translate([xx,-6.2,.75]) cube([1.5,.9,.25],center=true);
  txt("MAX30102",[0,1,1.95],1.0);
}
// MPU6050 / GY-521 style breakout, about 21 x 16 mm. Extents z -0.6 .. 1.6
module mpu6050() {
  pcb(21,16,1.2);
  chip(0,0,1.0,4.2,4.2,1.2,[.055,.06,.075]);
  resistor(-6,4.5,.85); resistor(6,4.5,.85); resistor(-6,-4.5,.85); resistor(6,-4.5,.85);
  for (xx=[-7.5,-4.5,-1.5,1.5,4.5,7.5]) color([.82,.68,.39]) translate([xx,-7,.75]) cube([1.4,.9,.25],center=true);
  txt("MPU6050",[0,0,1.8],1.0);
}
// TP4056 USB-C charger module, about 26 x 17 mm. Port at -x. Extents z -0.6 .. 3.2
module tp4056() {
  pcb(26,17,1.2);
  color(metal) translate([-9.7,0,1.9]) softbox(7.4,9,2.6,.6);
  color([.04,.04,.05]) translate([-13.42,0,1.9]) cube([.12,6.6,1.5],center=true);
  chip(2,3,1.05,5,4,.9);  chip(8,-3,.95,3.6,3,.7);
  color([.9,.1,.1]) translate([9,6,.85]) cube([1.6,.8,.5],center=true);
  color([.1,.8,.2]) translate([9,-6,.85]) cube([1.6,.8,.5],center=true);
  resistor(5,6,.85); resistor(-1,-6,.85);
}
// Li-Po cell, 28 x 18 x 4 mm (about 250-300 mAh class). Extents z 0 .. 4
module battery() {
  color([.78,.81,.85]) translate([0,0,2]) softbox(28,18,4,1.3);
  color([.55,.58,.63]) translate([0,0,3.95]) softbox(11,7,.3,.1);
  color([.75,.16,.12]) translate([15,4,2]) cube([5,1,.65],center=true);
  color([.1,.1,.12])   translate([15,-4,2]) cube([5,1,.65],center=true);
}
// Coin vibration motor, d 8 x 2.7 mm. Extents z 0 .. 2.7
module motor() {
  color([.12,.13,.15]) translate([0,0,1.35]) cylinder(d=8,h=2.7,center=true);
  color(metal) translate([0,0,2.76]) cylinder(d=3.6,h=.12,center=true);
}
// Motor driver mini board: S8050 transistor + 1N4148 diode + 1k resistor
module driver() {
  color(pcbcol) translate([0,0,.5]) cube([7,5,1],center=true);
  color([.08,.09,.11]) translate([-1.2,0,1.9]) cylinder(d=3,h=1.8,center=true,$fn=16);
  color([.85,.55,.2]) translate([1.8,0,1.3]) rotate([0,90,0]) cylinder(d=1.2,h=2.2,center=true,$fn=12);
}
// Slide power switch
module slide_switch() {
  color([.72,.75,.80]) softbox(8.6,3.8,3.2,.5);
  color([.08,.08,.10]) translate([1.2,0,2.0]) cube([2.8,1.8,1.4],center=true);
}
// Tactile switch for the SOS key (plunger points +x)
module tact() {
  color([.10,.10,.12]) cube([6,6,3.5],center=true);
  color(metal) rotate([0,90,0]) translate([0,0,3.0]) cylinder(d=3.4,h=1.4,center=true);
}

// ---------- shell ----------
module sleeve() {   // solid tunnel that leads the USB-C plug to the TP4056 port
  translate([-20.3,0,z_tp+1.9]) cube([5.4,12,6.6],center=true);
}
module usb_slot() { translate([-21.3,0,z_tp+1.9]) cube([7.8,9.8,3.9],center=true); }

module pendant_body() {
  difference() {
    union() {
      difference() {
        translate([0,0,fb]) cylinder(d=48,h=cav_top-fb);
        translate([0,0,ft]) cylinder(d=44.4,h=cav_top-ft+1);
      }
      sleeve();
    }
    usb_slot();
  }
}
module wrist_outer() { translate([0,0,(zt+fb)/2]) softbox(48,36,zt-fb,5); }
module wrist_body() {
  difference() {
    union() {
      difference() {
        intersection() { wrist_outer(); translate([-30,-25,fb-1]) cube([60,50,cav_top-fb+1]); }
        translate([0,0,ft]) linear_extrude(cav_top-ft+1)
          offset(r=3.2) square([44.4-6.4,32.4-6.4],center=true);
        translate([hr_x,0,fb-1]) cylinder(d=11,h=2.4);          // optical window hole
      }
      sleeve();
    }
    usb_slot();
  }
}
module wrist_lid() {
  translate([0,0,d_lid]) intersection() { wrist_outer(); translate([-30,-25,cav_top]) cube([60,50,6]); }
}
module straps() {
  for (s=[-1,1]) {
    translate([0,s*25,fb+4.0])  softbox(24,16,6,2.2);
    translate([0,s*40,fb+3.2])  softbox(22,30,2.4,1.1);
  }
}
module lug() {
  translate([0,25,(zt+fb)/2]) rotate([0,90,0])
    difference() { cylinder(d=9,h=5,center=true); cylinder(d=4,h=5.5,center=true); }
}
module shell_solid() {
  a = (focus == "all" ? shell_opacity : min(shell_opacity, 12))/100;   // shell turns see-through when a part is spotlighted
  color(shell_col, a) { if (is_wrist) { wrist_body(); straps(); } else { pendant_body(); lug(); } }
  color([.12,.14,.18], a) {
    if (is_wrist) wrist_lid();
    else translate([0,0,cav_top+d_lid]) cylinder(d=48,h=lid_t);
  }
  if (is_wrist) color([.30,.45,.60,.85]) translate([hr_x,0,fb-0.5]) cylinder(d=11,h=ft-(fb-0.5));
  color([.78,.14,.11]) translate([24.2,0,z_esp]) softbox(3.2,8,4.6,1.2);          // SOS key
  for (p = [[16,-9],[16,9]]) color(metal) translate([p[0],p[1],fb-0.1]) cylinder(d=2.2,h=.5,center=true);
}

// ---------- demo helpers ----------
module part(n) { if (focus == "all" || focus == n) children(); }   // spotlight: other parts are hidden
module cut_mod() {
  if (cutaway == "half")         difference() { union() children(); translate([-120,-120,-150]) cube([240,120,400]); }
  else if (cutaway == "quarter") difference() { union() children(); translate([0,-120,-150]) cube([120,120,400]); }
  else children();
}
module elink(x,y,z0,dz) {
  if (abs(dz) > 1) color([.55,.62,.75,.7]) translate([x,y,min(z0,z0+dz)]) cylinder(d=.45,h=abs(dz),$fn=8);
}
module product_geometry() {
  shell_solid();
  part("ESP32-C3") translate([0,0,z_esp+d_esp]) esp32();
  part("Switch")   translate([17.8,0,z_esp+d_esp]) tact();
  part("TP4056")   translate([tp_x,0,z_tp+d_tp]) tp4056();
  part("Switch")   translate([15,8,z_tp+0.9+d_tp]) slide_switch();
  part("Battery")  translate([bat_x,0,z_bat+d_bat]) battery();
  part("Motor")    translate([mot_x,0,z_bat+d_bat]) motor();
  part("Motor")    translate([drv[0],drv[1],z_bat+d_bat]) driver();
  part("MPU6050")  translate([mpu_x,0,z_mpu+d_mpu]) mpu6050();
  if (is_wrist) part("MAX30102") translate([hr_x,0,z_hr+d_hr]) rotate([180,0,0]) max30102();
}
module links() {
  elink(0,0,cav_top,d_lid);
  elink(0,0,z_esp,d_esp);
  elink(tp_x,0,z_tp,d_tp);
  elink(mpu_x,0,z_mpu,d_mpu);
  if (is_wrist) elink(hr_x,0,z_hr,d_hr);
}
module effects() {
  if (show_effects) {
    for (k=[0:2]) {                                   // BLE waves above the product
      ph = ($t*3 + k/3) % 1;
      color([.20,.72,1,0.6*(1-ph)]) translate([0,0,zt+d_lid+4])
        rotate_extrude($fn=48) translate([5+ph*20,0]) circle(d=.9,$fn=8);
    }
    color([1,.2,.15,0.12+0.14*pulse]) translate([24.2,0,z_esp]) sphere(d=9+6*pulse);   // SOS glow
    if (is_wrist) color([1,.1,.1,0.10+0.10*pulse])                                       // heart-rate light
      translate([hr_x,0,fb-0.5+d_hr]) rotate([180,0,0]) cylinder(d1=9,d2=9+14*(0.7+0.3*pulse),h=14);
  }
}
// Labels face the camera (uses $vpr; turn on View > Animate so they keep following the view).
// zp = real height of the part, slot = tidy height used while assembled (so labels never overlap).
module tag(s, zp, slot, hx, key, side=1) {
  if (show_labels) {
    hot = (focus == "all" || focus == key);
    g   = min(1, f/0.3);
    zl  = slot + (zp - slot)*g;
    rotate([0,0,spin]) translate([0,0,zshift]) {
      color(txt_col, hot ? 0.9 : 0.3)
        hull() { translate([side*hx,0,zp]) sphere(d=.5,$fn=8); translate([side*LX,0,zl]) sphere(d=.5,$fn=8); }
      translate([side*(LX+1.5),0,zl]) rotate([0,0,-spin]) rotate($vpr)
        color(txt_col, hot ? 1 : 0.35) linear_extrude(.6)
          text(s,size=3.4,valign="center",halign= side > 0 ? "left" : "right");
    }
  }
}
module tags() {
  // right side
  tag("ESP32-C3 · BLE",          z_esp+d_esp,     19,  11.3,       "ESP32-C3");
  tag("Nút SOS",                 z_esp+0.3,       14,  25.8,       "Switch");
  tag("Pin Li-Po",               z_bat+d_bat+5.7, 9,   bat_x+14,   "Battery");
  tag("Motor rung",              z_bat+d_bat-0.8, 4,   mot_x+4,    "Motor");
  tag("MPU6050 · Phát hiện ngã", z_mpu+d_mpu+.6,  -1,  mpu_x+10.5, "MPU6050");
  if (is_wrist) tag("MAX30102 · Nhịp tim", z_hr+d_hr-1, -6, hr_x+7, "MAX30102");
  // left side
  tag("TP4056 · Sạc USB-C",      z_tp+d_tp+1,     14,  17.6,       "TP4056", -1);
}

module scene() {
  rotate([0,0,spin]) translate([0,0,zshift]) {
    cut_mod() product_geometry();
    links();
    effects();
  }
  tags();
}
scene();

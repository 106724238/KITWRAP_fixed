/*
  SafeBand firmware - ESP32-C3 SuperMini
  Chức năng:
    - Nút SOS: bấm đúp trong 0.6s => gửi sự kiện SOS qua Bluetooth BLE
    - Cảm biến gia tốc MPU6050: phát hiện ngã (va mạnh rồi nằm yên)
    - Cảm biến nhịp tim MAX30102: đo 20s, nghỉ 40s (tắt LED để tiết kiệm pin)
    - Nhận lệnh từ app để rung motor (cảnh báo đếm ngược)

  Thư viện cần cài (Arduino IDE > Library Manager):
    - "SparkFun MAX3010x Pulse and Proximity Sensor Library"
  Board: "ESP32C3 Dev Module", bật "USB CDC On Boot = Enabled"

  Gói dữ liệu gửi sang điện thoại (4 byte, BLE notify):
    [0] bpm (0 = không đo được / chưa đeo)
    [1] sự kiện: 0 = không, 1 = SOS, 2 = NGÃ
    [2] nhịp không đều: 0/1
    [3] đang vận động mạnh: 0/1  (để app bỏ qua cảnh báo nhịp tim nhanh khi tập thể dục)
  Lệnh app gửi xuống (1 byte): 0 = tắt rung, 1 = rung liên tục (đếm ngược)
*/

#include <Wire.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include "MAX30105.h"
#include "heartRate.h"

// ---------- Chân kết nối ----------
const int SDA_PIN   = 4;
const int SCL_PIN   = 5;
const int BTN_PIN   = 3;   // nút nhấn nối GPIO3 với GND
const int MOTOR_PIN = 6;   // GPIO6 -> điện trở 1k -> chân B của transistor S8050

// ---------- BLE ----------
#define SERVICE_UUID "12345678-1234-5678-1234-56789abcdef0"
#define DATA_UUID    "12345678-1234-5678-1234-56789abcdef1"
#define CMD_UUID     "12345678-1234-5678-1234-56789abcdef2"

// ---------- Tham số có thể chỉnh ----------
const uint32_t MEASURE_MS      = 20000;  // thời gian đo nhịp tim mỗi lần
const uint32_t REST_MS         = 40000;  // thời gian nghỉ giữa 2 lần đo
const long     CONTACT_THRESH  = 20000;  // IR thấp hơn mức này = chưa đeo / hở da
const float    IRREGULAR_CV    = 0.20;   // độ lệch chuẩn / trung bình khoảng cách nhịp
const uint32_t DOUBLE_PRESS_MS = 600;
const float    IMPACT_G        = 2.5;    // va chạm mạnh hơn 2.5g
const float    STILL_TOL_G     = 0.35;   // nằm yên: |a| lệch khỏi 1g nhỏ hơn mức này
const uint32_t STILL_CHECK_MS  = 2000;   // quan sát 2s sau va chạm

const uint8_t EV_NONE = 0, EV_SOS = 1, EV_FALL = 2;
const uint8_t MPU_ADDR = 0x68;

// ---------- Biến toàn cục ----------
MAX30105 particleSensor;
BLECharacteristic *pData = nullptr;
bool deviceConnected = false;
volatile bool alarmActive = false;

// Đo nhịp tim
bool measuring = false;
uint32_t phaseStart = 0;
uint32_t lastBeat = 0;
const int MAX_IBI = 80;
float ibi[MAX_IBI];
int ibiCount = 0;
uint32_t imuSamples = 0, motionSamples = 0;

// Phát hiện ngã
enum FallState { F_IDLE, F_IMPACT };
FallState fallState = F_IDLE;
uint32_t fallT = 0;
bool movedAfterImpact = false;

// Nút bấm
bool btnPrev = HIGH;
uint32_t btnChange = 0, lastPress = 0;
int pressCount = 0;

// ---------- BLE callbacks ----------
class ServerCb : public BLEServerCallbacks {
  void onConnect(BLEServer *s) { deviceConnected = true; }
  void onDisconnect(BLEServer *s) {
    deviceConnected = false;
    alarmActive = false;
    s->getAdvertising()->start();   // quảng bá lại để app kết nối lại
  }
};

class CmdCb : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) {
    auto v = c->getValue();
    if (v.length() > 0) alarmActive = ((uint8_t)v[0] == 1);
  }
};

// ---------- Hàm tiện ích ----------
void vibrateOnce(int ms) {
  digitalWrite(MOTOR_PIN, HIGH);
  delay(ms);
  digitalWrite(MOTOR_PIN, LOW);
}

void vibrateWarn() {          // 3 nhịp rung dài = "chưa kết nối với điện thoại"
  for (int i = 0; i < 3; i++) { vibrateOnce(250); delay(150); }
}

void sendData(uint8_t bpm, uint8_t ev, uint8_t irr, uint8_t active) {
  if (!deviceConnected) {
    if (ev != EV_NONE) vibrateWarn();
    return;
  }
  uint8_t d[4] = { bpm, ev, irr, active };
  pData->setValue(d, 4);
  pData->notify();
  if (ev == EV_SOS) vibrateOnce(150);   // rung ngắn xác nhận đã gửi
}

void writeReg(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(val);
  Wire.endTransmission();
}

void initMPU() {
  writeReg(0x6B, 0x00);   // đánh thức MPU6050
  writeReg(0x1C, 0x10);   // thang đo +-8g (4096 LSB/g)
}

bool readAccelMag(float &mag) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom((int)MPU_ADDR, 6) != 6) return false;
  float g[3];
  for (int i = 0; i < 3; i++) {
    uint8_t h = Wire.read();
    uint8_t l = Wire.read();
    g[i] = (int16_t)((h << 8) | l) / 4096.0;
  }
  mag = sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]);
  return true;
}

// ---------- Nút SOS ----------
void handleButton(uint32_t now) {
  bool s = digitalRead(BTN_PIN);
  if (s != btnPrev && now - btnChange > 40) {   // chống dội phím 40ms
    btnChange = now;
    btnPrev = s;
    if (s == LOW) {                              // vừa nhấn xuống
      if (pressCount == 0 || now - lastPress > DOUBLE_PRESS_MS) pressCount = 1;
      else pressCount++;
      lastPress = now;
      if (pressCount >= 2) {
        pressCount = 0;
        sendData(0, EV_SOS, 0, 0);
      }
    }
  }
}

// ---------- Phát hiện ngã ----------
void handleImu(uint32_t now) {
  static uint32_t last = 0;
  if (now - last < 10) return;                   // đọc 100 lần/giây
  last = now;
  float mag;
  if (!readAccelMag(mag)) return;

  imuSamples++;
  if (fabs(mag - 1.0) > 0.3) motionSamples++;

  if (fallState == F_IDLE) {
    if (mag > IMPACT_G) {
      fallState = F_IMPACT;
      fallT = now;
      movedAfterImpact = false;
    }
  } else {
    if (now - fallT > 500 && fabs(mag - 1.0) > STILL_TOL_G) movedAfterImpact = true;
    if (now - fallT > STILL_CHECK_MS) {
      if (!movedAfterImpact) sendData(0, EV_FALL, 0, 0);   // va mạnh + nằm yên
      fallState = F_IDLE;
    }
  }
}

// ---------- Đo nhịp tim ----------
void startWindow(uint32_t now) {
  particleSensor.wakeUp();
  ibiCount = 0;
  lastBeat = 0;
  imuSamples = 0;
  motionSamples = 0;
  measuring = true;
  phaseStart = now;
}

void finishWindow(uint32_t now) {
  particleSensor.shutDown();
  measuring = false;
  phaseStart = now;

  uint8_t bpm = 0, irr = 0;
  if (ibiCount >= 8) {
    float mean = 0;
    for (int i = 0; i < ibiCount; i++) mean += ibi[i];
    mean /= ibiCount;
    float var = 0;
    for (int i = 0; i < ibiCount; i++) var += (ibi[i] - mean) * (ibi[i] - mean);
    float sd = sqrt(var / ibiCount);
    bpm = (uint8_t)constrain(60000.0 / mean, 0, 255);
    irr = (sd / mean) > IRREGULAR_CV ? 1 : 0;
  }
  uint8_t active = (imuSamples > 0 && (float)motionSamples / imuSamples > 0.2) ? 1 : 0;
  Serial.printf("bpm=%u irregular=%u active=%u beats=%d\n", bpm, irr, active, ibiCount);
  sendData(bpm, EV_NONE, irr, active);
}

void handleHeartRate(uint32_t now) {
  if (!measuring) {
    if (now - phaseStart >= REST_MS) startWindow(now);
    return;
  }
  long ir = particleSensor.getIR();
  if (ir > CONTACT_THRESH) {
    if (checkForBeat(ir)) {
      if (lastBeat > 0) {
        long d = now - lastBeat;
        if (d > 300 && d < 1800 && ibiCount < MAX_IBI) ibi[ibiCount++] = d;
      }
      lastBeat = now;
    }
  } else {
    lastBeat = 0;
  }
  if (now - phaseStart >= MEASURE_MS) finishWindow(now);
}

// ---------- Rung cảnh báo ----------
void handleAlarm(uint32_t now) {
  static uint32_t last = 0;
  static bool on = false;
  if (!alarmActive) {
    if (on) { digitalWrite(MOTOR_PIN, LOW); on = false; }
    return;
  }
  if (now - last >= 300) {
    last = now;
    on = !on;
    digitalWrite(MOTOR_PIN, on ? HIGH : LOW);
  }
}

// ---------- setup / loop ----------
void setup() {
  Serial.begin(115200);
  pinMode(BTN_PIN, INPUT_PULLUP);
  pinMode(MOTOR_PIN, OUTPUT);
  digitalWrite(MOTOR_PIN, LOW);

  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(400000);
  initMPU();

  if (!particleSensor.begin(Wire, I2C_SPEED_FAST)) {
    Serial.println("Khong tim thay MAX30102 - kiem tra day noi!");
  }
  // setup(độ sáng LED, số mẫu trung bình, chế độ LED, tốc độ mẫu, độ rộng xung, dải ADC)
  // Đeo ở cổ tay tín hiệu yếu hơn đầu ngón tay: nếu bpm = 0, thử tăng 0x3F lên 0x7F
  particleSensor.setup(0x3F, 1, 2, 100, 411, 4096);
  particleSensor.setPulseAmplitudeRed(0x00);   // chỉ cần IR để đo nhịp tim, tắt đỏ cho đỡ tốn pin

  BLEDevice::init("SafeBand");
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ServerCb());
  BLEService *service = server->createService(SERVICE_UUID);

  pData = service->createCharacteristic(DATA_UUID, BLECharacteristic::PROPERTY_NOTIFY);
  pData->addDescriptor(new BLE2902());

  BLECharacteristic *cmd = service->createCharacteristic(
    CMD_UUID, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  cmd->setCallbacks(new CmdCb());

  service->start();
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();

  phaseStart = millis() - REST_MS;   // bắt đầu đo ngay khi bật nguồn
  Serial.println("SafeBand san sang");
}

void loop() {
  uint32_t now = millis();
  handleButton(now);
  handleImu(now);
  handleHeartRate(now);
  handleAlarm(now);
  if (!measuring) delay(5);
}

# Project 7: Pocket Weather Station
from machine import Pin, I2C
import time, dht, ssd1306

sensor = dht.DHT11(Pin(2))          # data on GPIO 2
i2c = I2C(0, sda=Pin(10), scl=Pin(11))
screen = ssd1306.SSD1306_I2C(128, 64, i2c)
while True:
    screen.fill(0)                    # clear the screen
    screen.text("MY WEATHER", 0, 0)   # text, x, y
    try:
        sensor.measure()              # take a reading
        temp_f = sensor.temperature() * 9 / 5 + 32
        humid = sensor.humidity()
        screen.text(f"Temp: {temp_f:.1f} F", 0, 24)
        screen.text(f"Humidity: {humid} %", 0, 44)
    except OSError:
        screen.text("Sensor?", 0, 24)  # reading failed
    screen.show()                     # show it!
    time.sleep(2)                     # DHT11 needs a rest

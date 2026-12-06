# Norrland Atlas 14 Pro: Technical Specifications

*Sample document for learning. Norrland Computer Company, the Atlas 14 Pro and the Halcyon chips are made up.*

Document version 3.2, published November 18, 2026. Applies to model number NA14-P26, sold from October 2026.

## 1. Overview

The Atlas 14 Pro is a 14-inch laptop for software developers, photographers and video editors who want desktop-class performance in a bag-friendly size. It is built around the Halcyon H8 processor family and a 14.2-inch mini-LED display. It is sold in three configurations: Standard, Performance and Creator. Every configuration uses the same aluminum chassis, keyboard, ports, speakers and battery, so the differences are limited to the processor, graphics, memory, storage and display panel.

The Atlas 14 Pro replaces the Atlas 14 (model NA14-24) from 2024. Compared with that model, it is 9% thinner, 120 grams lighter, and has a larger 84 watt-hour battery instead of 72 watt-hours.

## 2. Configurations

- Standard: Halcyon H8 processor with 12 cores, integrated Halcyon Arc graphics, 16 GB of memory, 512 GB SSD, 14.2-inch 2.8K display at 120 Hz.
- Performance: Halcyon H8 Pro processor with 16 cores, Halcyon RX 40 discrete graphics with 8 GB of video memory, 32 GB of memory, 1 TB SSD, 14.2-inch 3K mini-LED display at 165 Hz.
- Creator: Halcyon H8 Max processor with 16 cores, Halcyon RX 60 discrete graphics with 12 GB of video memory, 64 GB of memory, 2 TB SSD, 14.2-inch 3K mini-LED display at 165 Hz with factory color calibration.

Build-to-order options on the Norrland website allow the Performance configuration to be ordered with 64 GB of memory, and the Performance and Creator configurations to be ordered with a 4 TB SSD. The Standard configuration cannot be ordered with discrete graphics or the mini-LED display. Two colors are available for every configuration: Graphite and Glacier Silver.

## 3. Processor

All three processors are built on a 3-nanometer process and combine performance cores, which handle demanding single tasks, with efficiency cores, which handle background work while using less power.

- Halcyon H8: 12 cores (4 performance cores and 8 efficiency cores), 16 threads, maximum boost clock of 5.1 GHz, 24 MB of cache.
- Halcyon H8 Pro: 16 cores (6 performance cores and 10 efficiency cores), 22 threads, maximum boost clock of 5.4 GHz, 36 MB of cache.
- Halcyon H8 Max: 16 cores (8 performance cores and 8 efficiency cores), 24 threads, maximum boost clock of 5.6 GHz, 36 MB of cache.

The processor can draw up to 45 watts for sustained workloads and up to 80 watts in short bursts of about 30 seconds. Every processor includes a neural processing unit (NPU) rated at 55 trillion operations per second (TOPS), used for on-device features such as background blur, noise removal and live captions.

In Norrland's internal testing, the H8 Max compiles a large C++ project (the Chromium browser) 38% faster than the previous Atlas 14. In a sustained 10-minute multi-core rendering test, the Creator configuration keeps 94% of its starting performance, while the Standard configuration keeps 88%.

## 4. Graphics

The Standard configuration uses integrated Halcyon Arc graphics, which share system memory and can use up to half of the installed memory as video memory. It is suitable for photo editing, light video editing and older or less demanding games.

The Performance configuration adds Halcyon RX 40 discrete graphics with 8 GB of GDDR7 video memory and a maximum power of 90 watts. The Creator configuration uses Halcyon RX 60 discrete graphics with 12 GB of GDDR7 video memory and a maximum power of 115 watts. When the processor and graphics are both under full load, the combined system power is limited to 140 watts.

Both discrete graphics chips support hardware ray tracing, AI upscaling and hardware video encoding and decoding for H.264, HEVC and AV1, including 8K AV1 encoding. A MUX switch lets the discrete graphics drive the built-in display directly, which lowers input lag in games. The MUX switch can be toggled in the Norrland Control Center app and requires a restart.

In Norrland's testing at the display's native 3K resolution with medium settings, the Creator configuration averages 88 frames per second in a typical modern action game, and the Performance configuration averages 67 frames per second. With AI upscaling turned on, those figures rise to 131 and 104 frames per second.

## 5. Memory

Memory is LPDDR5X running at 8533 MT/s, in a dual-channel configuration. Memory is soldered to the main board and cannot be upgraded after purchase, so choose the amount you need when ordering. The available sizes are 16 GB, 32 GB and 64 GB.

Norrland recommends 32 GB or more for professional video editing, running virtual machines or local AI models, and 64 GB for 8K video timelines or very large photo panoramas.

## 6. Storage

Every configuration uses a PCIe Gen 5 NVMe solid-state drive in the M.2 2280 size. The SSD is user-replaceable. Sequential read speeds are up to 12,400 MB/s and sequential write speeds are up to 11,800 MB/s on the 2 TB and 4 TB drives. The 512 GB drive in the Standard configuration reaches up to 7,000 MB/s read and 5,500 MB/s write.

There is one M.2 slot. There is no second slot for an additional drive, so increasing storage means replacing the existing drive or using external storage. The drive is protected with hardware encryption, and the encryption key is stored in the security chip described in the Security section.

## 7. Display

The Standard configuration has a 14.2-inch IPS display with a resolution of 2880 by 1800 pixels (2.8K), a refresh rate of 120 Hz, a typical brightness of 500 nits, and 100% coverage of the sRGB color space. It has a matte anti-glare finish.

The Performance and Creator configurations have a 14.2-inch mini-LED display with a resolution of 3024 by 1890 pixels (3K), a refresh rate of 165 Hz with variable refresh rate from 48 Hz to 165 Hz, and 1,512 local dimming zones. Brightness is 600 nits for everyday content and up to 1,600 nits peak for HDR content. The panel covers 100% of the DCI-P3 color space and is certified VESA DisplayHDR 1000. The mini-LED panel has a glossy finish with an anti-reflective coating that reflects about 1.5% of incoming light.

The Creator configuration's display is calibrated at the factory to an average color error (Delta E) below 1.0, and each laptop ships with its own printed calibration report. All displays have an aspect ratio of 16:10 and a hinge that opens to 155 degrees. None of the displays is a touchscreen.

## 8. Ports

The left side of the laptop has:

- One MagCharge magnetic power port.
- Two Thunderbolt 5 ports with USB-C connectors, each supporting data transfer up to 80 Gbps (up to 120 Gbps in one direction for displays), USB Power Delivery charging up to 140 watts, and DisplayPort 2.1 video output.
- One HDMI 2.1 port supporting up to 4K at 144 Hz or 8K at 60 Hz.

The right side of the laptop has:

- One USB-C 10 Gbps port (USB 3.2 Gen 2) that supports charging and DisplayPort 1.4 video output.
- One USB-A 10 Gbps port (USB 3.2 Gen 2).
- One full-size SD Express card reader, with transfer speeds up to 985 MB/s with SD Express cards and up to 312 MB/s with UHS-II cards.
- One 3.5 mm headphone jack that supports high-impedance headphones up to 600 ohms.

There is no Ethernet port. A Norrland USB-C to 2.5 Gigabit Ethernet adapter is sold separately. The laptop can be charged from either Thunderbolt 5 port, the right-side USB-C port or the MagCharge port.

## 9. External displays

The Standard configuration supports up to three external displays at the same time: two displays connected to the Thunderbolt 5 ports and one connected to the HDMI port. With integrated graphics, each external display can run at up to 4K at 120 Hz.

The Performance and Creator configurations support up to four external displays at the same time, using both Thunderbolt 5 ports, the HDMI port and the right-side USB-C port. One display can run at up to 8K at 60 Hz, or two displays at up to 6K at 60 Hz, or four displays at up to 4K at 144 Hz.

A charger can be connected to the MagCharge port, or to a Thunderbolt 5 port, while external displays are in use. A Thunderbolt 5 dock or a monitor with USB-C power delivery can charge the laptop and carry video over a single cable. To charge at full speed this way, the dock or monitor must supply at least 100 watts.

## 10. Wireless

Wi-Fi 7 (802.11be) with 2x2 antennas, supporting the 2.4 GHz, 5 GHz and 6 GHz bands, 320 MHz channels and multi-link operation. Peak theoretical speed is 5.8 Gbps.

Bluetooth 5.4, supporting LE Audio and connecting up to seven devices at the same time.

There is no cellular modem and no SIM card slot. Norrland does not offer a cellular version of the Atlas 14 Pro.

## 11. Battery and charging

The battery is an 84 watt-hour lithium-polymer battery. It is not user-replaceable, but it can be replaced by a Norrland Authorized Service Provider.

Battery life varies by configuration and use. In Norrland's testing with the display at 200 nits:

- Standard: up to 18 hours of local video playback, up to 14 hours of web browsing over Wi-Fi.
- Performance: up to 15 hours of local video playback, up to 12 hours of web browsing over Wi-Fi.
- Creator: up to 13 hours of local video playback, up to 10 hours of web browsing over Wi-Fi.

Under heavy loads such as 4K video export or gaming, battery life is between 1.5 and 3 hours depending on the configuration and the task. On battery power, the discrete graphics are limited to 60 watts to extend runtime, so games and renders run more slowly than when plugged in.

The Standard configuration ships with a 100-watt USB-C charger. The Performance and Creator configurations ship with a 140-watt USB-C charger. Both chargers come with a 2-meter USB-C to MagCharge cable. With the 140-watt charger, the battery charges from 0 to 50% in 30 minutes and to 100% in about 95 minutes. With the 100-watt charger, it charges to 50% in 40 minutes.

The laptop can also charge from USB-C chargers as low as 30 watts, but at that power it charges slowly and may still drain under heavy use. A Battery Care setting in the Norrland Control Center app can stop charging at 80% to extend the battery's lifespan. The battery is designed to keep at least 80% of its original capacity after 1,000 full charge cycles.

## 12. Cooling and fan noise

The cooling system uses a vapor chamber that covers both the processor and the graphics chip, two fans with 97 liquid-crystal-polymer blades each, and four exhaust vents along the back and sides. Air is drawn in through the bottom panel, so the laptop should not be used on soft surfaces such as a bed or a sofa cushion for long periods under heavy load.

There are three performance modes, which can be switched with the Fn + Q keys or in the Norrland Control Center app:

- Quiet: the fans are limited to 26 decibels (dBA), measured 30 cm from the laptop, and the processor is limited to 25 watts. The fans can turn off completely during light tasks such as writing or browsing.
- Balanced: the default. Fan noise stays under 36 dBA in most workloads.
- Turbo: available only when the charger is connected. Allows the highest sustained power. Fan noise reaches up to 48 dBA.

Under a sustained full load in Turbo mode, the keyboard surface stays below 43 °C (109 °F) and the bottom panel stays below 50 °C (122 °F). Using the laptop directly on your lap while in Turbo mode is not recommended.

## 13. Keyboard and trackpad

The keyboard is a full-size, backlit chiclet keyboard with 1.3 mm of key travel and 3-zone white backlighting with three brightness levels. It includes a row of full-height function keys and dedicated keys for screen brightness, volume, microphone mute and camera privacy. There is no numeric keypad.

The keyboard is offered in 18 language layouts, including US English, UK English, German, French, Spanish, Nordic, Japanese and Korean. Layouts are fixed at purchase.

The glass trackpad measures 135 by 85 mm and uses a haptic motor instead of a physical click mechanism, so it can be clicked anywhere on its surface. Click strength can be set to light, medium or firm. The trackpad supports multi-finger gestures. It does not support pen or stylus input.

## 14. Camera, microphones and speakers

The camera is a 1080p (Full HD) webcam with a 5-megapixel sensor, recording at up to 60 frames per second, with an infrared sensor for face sign-in. A physical privacy shutter covers the lens, and a separate electrical camera-off key disconnects the camera completely. A white light next to the camera turns on whenever it is active and cannot be turned off by software.

There are three studio-quality microphones with beamforming and AI noise removal running on the NPU.

There are four speakers: two 2-watt tweeters and two 3-watt woofers, for 10 watts in total, with Dolby Atmos support. Maximum volume is 84 decibels measured at 50 cm.

## 15. Security and sign-in

The Atlas 14 Pro supports two kinds of biometric sign-in: face sign-in using the infrared camera, and a fingerprint reader built into the power button. Both can be used together.

A dedicated security chip, the Norrland Vault chip, stores encryption keys, fingerprint data and face data. This data never leaves the chip and is not uploaded to Norrland. The laptop supports Secure Boot, full-disk encryption and firmware that is checked for tampering at every start. Firmware updates are signed by Norrland and delivered through the Norrland Update app.

A Kensington Nano security slot is located on the right side, next to the USB-A port.

## 16. Size, weight and build

- Height: 16.9 mm (0.67 inches) at the thickest point.
- Width: 312 mm (12.28 inches).
- Depth: 221 mm (8.70 inches).
- Weight of the Standard configuration: 1.49 kg (3.28 pounds).
- Weight of the Performance and Creator configurations: 1.62 kg (3.57 pounds).
- 100-watt charger: 210 grams. 140-watt charger: 285 grams.

The lid and bottom panel are made of 6000-series aluminum, of which 70% is recycled. The keyboard surround is made from a single piece of aluminum. The display hinge has been tested to 30,000 open-and-close cycles. The laptop has passed 12 MIL-STD-810H durability tests, including drops of 76 cm onto plywood while closed, vibration, humidity, and operation from -20 °C to 60 °C in short-term tests. These are laboratory tests and are not a guarantee against damage.

The laptop fits in most bags and sleeves designed for 14-inch laptops, and Norrland's own Atlas 14 sleeve is sold separately.

## 17. Operating system and software

The Atlas 14 Pro ships with Windows 11 Pro. Norrland provides official drivers for Ubuntu 24.04 LTS and Fedora 41, and Linux is fully supported on the Standard and Performance configurations. On the Creator configuration, Linux is supported, but the factory display color calibration and the MUX switch are only available in Windows.

Preinstalled Norrland software is limited to Norrland Control Center (performance modes, battery care, MUX switch, keyboard backlight and display color profiles) and Norrland Update (drivers and firmware). No trial software, games or third-party apps are preinstalled.

Norrland provides driver and firmware updates for at least 6 years from the original release date, until at least October 2032. BIOS and firmware updates can also be installed from a USB drive without an operating system.

## 18. Upgrades and repairs

The bottom panel is held by eight Torx T5 screws, which are captive, so they stay attached to the panel when loosened. With the panel removed, the following parts can be replaced by the owner without voiding the warranty:

- The M.2 2280 SSD.
- The Wi-Fi and Bluetooth card.
- The two fans.
- The speakers.

The memory, processor and graphics chips are soldered and cannot be replaced or upgraded. The battery, display, keyboard and trackpad can be replaced, but Norrland recommends having these done by a Norrland Authorized Service Provider. Repair manuals, part numbers and replacement parts are sold on the Norrland Parts Store for at least 7 years after release. The laptop scores 8 out of 10 on Norrland's internal repairability rating.

## 19. Operating environment

- Operating temperature: 0 °C to 35 °C (32 °F to 95 °F).
- Storage temperature: -25 °C to 45 °C (-13 °F to 113 °F).
- Relative humidity: 10% to 90%, non-condensing.
- Operating altitude: tested up to 3,000 meters (10,000 feet).

The Atlas 14 Pro is not water-resistant. The keyboard has a drainage channel that can direct up to 60 ml of spilled liquid out of the bottom of the laptop, which may limit damage from a small spill, but liquid damage is not covered by the standard warranty.

## 20. In the box

- The Atlas 14 Pro laptop.
- A 100-watt USB-C charger (Standard) or a 140-watt USB-C charger (Performance and Creator).
- A 2-meter USB-C to MagCharge cable.
- A quick start guide and safety and warranty information.
- On the Creator configuration only: a printed display calibration report and a microfiber cleaning cloth.

A USB-C to USB-C cable, a laptop sleeve, an Ethernet adapter and a mouse are not included. The charger plug type matches the country where the laptop is purchased. The packaging is 100% plastic-free and made from recycled paper fiber.

## 21. Warranty and support

Every Atlas 14 Pro includes a 2-year limited warranty covering defects in materials and workmanship, including the battery. The battery is covered if it holds less than 80% of its original capacity within the warranty period. The standard warranty does not cover accidental damage, such as drops, cracked screens or liquid spills, or damage from unauthorized repairs.

Norrland Care+ extends the warranty to 4 years in total and adds coverage for up to two accidental damage incidents per year, including drops, cracked screens and liquid spills. Care+ must be purchased within 60 days of buying the laptop. Each accidental damage repair has a service fee: 99 US dollars for screen or exterior damage, and 249 US dollars for other damage such as liquid damage.

Support is available through the Norrland Support website, by live chat from 7 am to 10 pm Central European Time on weekdays, and by email at support@norrland.example. Norrland does not offer phone support. Warranty repairs are handled by mail-in service with free shipping both ways, and repairs are completed within 7 business days after the laptop arrives at the repair center in most cases. Customers with Care+ can request on-site repair in the United States, Canada, the United Kingdom and the European Union, where a technician visits within 2 business days.

## 22. Certifications and compliance

The Atlas 14 Pro is ENERGY STAR certified and EPEAT Gold registered. The display is TÜV Rheinland certified for low blue light (hardware solution) and flicker-free operation. The laptop complies with FCC Part 15 Class B, the EU Radio Equipment Directive, and RoHS. It meets the US Department of Transportation and IATA rules for carrying lithium batteries on aircraft, because its 84 watt-hour battery is under the 100 watt-hour limit, so it can be carried in cabin baggage on commercial flights.

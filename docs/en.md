# Smart #1 / #3 / #5

Smart #1, #3, #5 electric cars: battery, range and charging status

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Smart #1 / #3 / #5** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and enter the e-mail and password of your **Hello Smart** account (Europe). Save, then use **Test the connection**: the integration lists the vehicles of the account.

- **Refresh interval**: how often a vehicle is read (5 minutes minimum, the Smart cloud limits frequent requests).
- **Low battery threshold**: level (%) under which the _Battery low_ trigger fires.

The credentials are only sent to the Smart cloud, and are never written to the logs.

## Usage

Run a device scan: each vehicle of the account appears as a device (identified by its VIN) with the **battery level**, the **range**, the **charging** and **plugged in** states and the **charging power**. The values are read from the Smart cloud: the car is not reached directly, so the integration needs an Internet connection. They can be used on dashboards, in scenes and in the history charts.

### Scenes and dashboards

**Triggers**: _Charging started_, _Charging finished_ and _Battery low_, with the variables vehicle name, battery level and range.

**Action**: _Refresh a vehicle_ reads the car now and returns the battery level, the range and the charging state.

**Widget**: _Vehicle status_ shows the battery, the range and the charging state of the vehicle chosen in its settings, with a refresh button.

## Limits

This first version is read-only: it does not send commands to the car (air conditioning, locking, starting a charge). It relies on the unofficial Smart cloud API used by the Home Assistant integration [SmartHashtag](https://github.com/DasBasti/SmartHashtag), which can change without notice. A wrong password is not retried automatically, to avoid locking your account.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-smart-1-3-5/issues).

/* micropolisJS. Adapted by Graeme McCutcheon from Micropolis.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details. Alternatively,
 * consult http://micropolisjs.graememcc.co.uk/LICENSE and
 * http://micropolisjs.graememcc.co.uk/COPYING
 *
 */
import { BaseToolConnector } from './BaseToolConnector.js';
import { Tile, ZoneUtils } from '../Tile.js';

export class WireTool extends BaseToolConnector {

    constructor ( map ) {

        super()
        this.init( 5, map, true, true );
        
    }

    layWire ( x, y ) {

        this.doAutoBulldoze( x, y );
        let cost = 5;
        let tile = this._worldEffects.getTileValue( x, y );
        tile = ZoneUtils.normalizeRoad( tile );

        if (tile >= Tile.WATER_LOW && tile <= Tile.WATER_HIGH) tile = Tile.RIVER;   // Optimum Sim: shores can be bridged like any other water
        // Optimum Sim: a planned line knows which way it runs (0 up/down, 1 across), so it needn't guess from its neighbours
        if (tile === Tile.RIVER && this.way !== undefined) { this._worldEffects.setTile(x, y, this.way ? Tile.VPOWER : Tile.HPOWER, Tile.CONDBIT | Tile.BULLBIT); this.addCost(25); this.checkZoneConnections(x, y); return this.TOOLRESULT_OK; }
        switch (tile) {
            case Tile.DIRT: this._worldEffects.setTile(x, y, Tile.LHPOWER, Tile.CONDBIT | Tile.BURNBIT | Tile.BULLBIT); break;
            case Tile.RIVER: case Tile.REDGE: case Tile.CHANNEL:
                cost = 25;
                if (x < this._map.width - 1) {
                    tile = this._worldEffects.getTile(x + 1, y);
                    if (tile.isConductive()) {
                        tile = tile.getValue();
                        tile = ZoneUtils.normalizeRoad(tile);
                        if (tile != Tile.HROADPOWER && tile != Tile.RAILHPOWERV && tile != Tile.HPOWER) {
                            this._worldEffects.setTile(x, y, Tile.VPOWER, Tile.CONDBIT | Tile.BULLBIT);
                            break;
                        }
                    }
                }
                if (x > 0) {
                    tile = this._worldEffects.getTile(x - 1, y);
                    if (tile.isConductive()) {
                        tile = tile.getValue();
                        tile = ZoneUtils.normalizeRoad(tile);
                        if (tile != Tile.HROADPOWER && tile != Tile.RAILHPOWERV && tile != Tile.HPOWER) {
                            this._worldEffects.setTile(x, y, Tile.VPOWER, Tile.CONDBIT | Tile.BULLBIT);
                            break;
                        }
                    }
                }
                if (y < this._map.height - 1) {
                    tile = this._worldEffects.getTile(x, y + 1);
                    if (tile.isConductive()) {
                        tile = tile.getValue();
                        tile = ZoneUtils.normalizeRoad(tile);
                        if (tile != Tile.VROADPOWER && tile != Tile.RAILVPOWERH && tile != Tile.VPOWER) {
                            this._worldEffects.setTile(x, y, Tile.HPOWER, Tile.CONDBIT | Tile.BULLBIT);
                            break;
                        }
                    }
                }
                if (y > 0) {
                    tile = this._worldEffects.getTile(x, y - 1);
                    if (tile.isConductive()) {
                        tile = tile.getValue();
                        tile = ZoneUtils.normalizeRoad(tile);
                        if (tile != Tile.VROADPOWER && tile != Tile.RAILVPOWERH && tile != Tile.VPOWER) {
                            this._worldEffects.setTile(x, y, Tile.HPOWER, Tile.CONDBIT | Tile.BULLBIT);
                            break;
                        }
                    }
                }
                return this.TOOLRESULT_FAILED;

            case Tile.ROADS: this._worldEffects.setTile(x, y, Tile.HROADPOWER, Tile.CONDBIT | Tile.BURNBIT | Tile.BULLBIT); break;
            case Tile.ROADS2: this._worldEffects.setTile(x, y, Tile.VROADPOWER, Tile.CONDBIT | Tile.BURNBIT | Tile.BULLBIT); break;
            case Tile.LHRAIL: this._worldEffects.setTile(x, y, Tile.RAILHPOWERV, Tile.CONDBIT | Tile.BURNBIT | Tile.BULLBIT); break;
            case Tile.LVRAIL: this._worldEffects.setTile(x, y, Tile.RAILVPOWERH, Tile.CONDBIT | Tile.BURNBIT | Tile.BULLBIT); break;
            default: return this.TOOLRESULT_FAILED;
        }

        this.addCost( cost );
        this.checkZoneConnections( x, y );
        return this.TOOLRESULT_OK;

    }

    doTool ( x, y, blockMaps ) {

        this.result = this.layWire( x, y ); 

    }
}
// TSKit Testing Environment
namespace TSKitTesting {

    const MCACoords = CoordConfig.create(0, 0, 1, -1)
    const GridConfig = SpatialSystem.createGridConfig(
        16, 16,
        MCACoords
    )

    const testGrid = SpatialSystem.createGrid<Circle>(GridConfig)

    export let circles: Circle[] = []
    export let circleVs: Vector2[] = []
    export let rendered = 0
    export function makeCircle() {
        const startPos = Vector2.create(1, 1)
        let circle = Circle.create(startPos, 2)
        SpatialSystem.register(testGrid, circle.center)

        circles.push(circle)
        circleVs.push(Vector2.create(20, 0))

        scene.createRenderable(0, () => {
            screen.setPixel(circle.center.x, circle.center.y, 1)
        })
        rendered++
        if (rendered > 0) return
        scene.createRenderable(0, () => {
            for (let angle = 0; angle < 360; angle++) {
                const radians = angle * Math.PI / 180

                const x = circle.center.x + circle.radius * Math.cos(radians)
                const y = circle.center.y + circle.radius * Math.sin(radians)

                screen.setPixel(Math.floor(x), Math.floor(y), 1)
            }
        })
    }

    export function CircleTest() {
        game.stats = true
        console.minPriority = 0
        let count = 0
        game.onUpdateInterval(500, function () {
            makeCircle()
            count++
            console.debug("Circles: " + count)
        })

        // Give circles movement
        const gravity = 300
        game.onUpdate(function () {
            const dt = control.eventContext().deltaTime

            for (let i = 0; i < circles.length; i++) {

                const circle = circles[i]
                const velocity = circleVs[i]

                velocity.y += gravity * dt

                const position = circle.center

                position.x += velocity.x * dt
                position.y += velocity.y * dt

            }
        })

        const iterations = 3
        game.onUpdate(function () {
            for (let iteration = 0; iteration < iterations; iteration++) {
                for (let i = 0; i < circles.length; i++) {
                    const circle = circles[i]
                    const velocity = circleVs[i]
                    const position = circle.center

                    // Screen boundaries
                    if (position.x < circle.radius) {
                        position.x = circle.radius
                        if (velocity.x < 0) velocity.x *= -0.5
                    }
                    else if (position.x > 160 - circle.radius) {
                        position.x = 160 - circle.radius
                        if (velocity.x > 0) velocity.x *= -0.5
                    }

                    if (position.y < circle.radius) {
                        position.y = circle.radius
                        if (velocity.y < 0) velocity.y *= -0.5
                    }
                    else if (position.y > 120 - circle.radius) {
                        position.y = 120 - circle.radius
                        if (velocity.y > 0) velocity.y *= -0.5
                    }

                    // Circle collisions
                    for (let j = i + 1; j < circles.length; j++) {
                        const otherCircle = circles[j]
                        const otherVelocity = circleVs[j]

                        const pen = Circle.getPenetration(circle, otherCircle)
                        if (pen <= 0) continue

                        const dir = Circle.getNormal(circle, otherCircle)
                        const correction = pen * 0.5

                        circle.center.x -= dir.x * correction
                        circle.center.y -= dir.y * correction
                        otherCircle.center.x += dir.x * correction
                        otherCircle.center.y += dir.y * correction

                        // Velocity response
                        const rvx = otherVelocity.x - velocity.x
                        const rvy = otherVelocity.y - velocity.y
                        const alongNormal = rvx * dir.x + rvy * dir.y

                        if (alongNormal < 0) {
                            const impulse = -(1 + 0.5) * alongNormal * 0.5

                            velocity.x -= impulse * dir.x
                            velocity.y -= impulse * dir.y

                            otherVelocity.x += impulse * dir.x
                            otherVelocity.y += impulse * dir.y
                        }
                    }
                }
            }
        })
    }
}

namespace SpatialSystem {

    export interface GridConfig {
        cellWidth: number
        cellHeight: number

        coordConfig: CoordConfig
    }

    export function createGridConfig(
        cellWidth: number,
        cellHeight: number,
        coordConfig: CoordConfig
    ) {
        return {
            cellWidth,
            cellHeight,
            coordConfig
        }
    }

    export interface Grid {
        config: GridConfig

        elements: Dictionary<Vector2>
        cells: Dictionary<Vector2[]>
    }

    export function createGrid<T>(config: GridConfig): Grid {
        return {
            config,
            elements: {},
            cells: {}
        }
    }

    export function getCellCoordinate(
        grid: Grid,
        position: Vector2
    ): Vector2 {
        const config = grid.config
        const coordinates = config.coordConfig

        return Vector2.create(
            Math.floor(
                (position.x - coordinates.originX) *
                coordinates.axisX / config.cellWidth
            ),
            Math.floor(
                (position.y - coordinates.originY) *
                coordinates.axisY / config.cellHeight
            )
        )
    }

    export function getCellKey(coordinate: Vector2) {
        return Vector2.toString(coordinate)
    }

    export function getCell(
        grid: Grid,
        coordinate: Vector2
    ): Vector2[] {
        const key = getCellKey(coordinate)

        if (!grid.cells[key]) {
            grid.cells[key] = []
        }

        return grid.cells[key]
    }

    export function register(
        grid: Grid,
        value: Vector2
    ): void {
        //const id = Identity.getID(value)
        insert(grid, value)
    }

    function insert(grid: Grid, value: Vector2): void {
        const coordinate = getCellCoordinate(grid, value)
        const cell = getCell(grid, coordinate)
        cell.push(value)
    }

    export function unregister(
        grid: Grid,
        value: Vector2
    ): void {
        const coordinate = getCellCoordinate(grid, value)
        const key = getCellKey(coordinate)
        const cell = grid.cells[key]

        if (!cell) return

        const index = cell.indexOf(value)

        if (index >= 0) {
            cell.removeAt(index)
        }

        if (cell.length == 0) {
            delete grid.cells[key]
        }
    }

    // UPDATES

    /**
     * Updates all elements within a cell,
     * Ensures they are placed in the correct cell and removed from the previous cell
     */
    export function updateCell(
        grid: Grid,
        cellCoord: Vector2
    ) {
        const key = getCellKey(cellCoord)
        const cell = grid.cells[key]
        for(let element of cell){
            const otherCellCoord = getCellCoordinate(grid, element)
            const otherKey = getCellKey(otherCellCoord)

            if(key != otherKey){
                grid.cells[otherKey].push(element)
                cell.removeElement(element)
            }
        }
    }

    /**
     * Updates a specific Vector2 object and moves it into the correct cell
     * FIX: needs to also remove it from the old cell,
     * possibly need a function that can find a Vector2 in a Grid no matter what cell it's in
     */
    export function updatePosition(grid: Grid, position: Vector2) {

    }
}

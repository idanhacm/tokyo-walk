# Taitō · 台東区

[Tracking issue #6](https://github.com/idanhacm/tokyo-walk/issues/6) covers the full ward. The playable baseline includes 16 stops. Its simplest test route is a straight walk from Kaminarimon through Nakamise and Hōzōmon toward the steps of Sensō-ji.

Coordinates are local metres east and south from 139.796641° E, 35.71067° N. The importer uses a uniform local scale for zoom-16 Web Mercator tiles. Streets, rail, water and buildings were clipped and simplified on 2026-12-14 using 61 GSI tiles and the 2020 administrative outline for 13106. Numeric geometry omits names and addresses. See the [data notices](../../NOTICE.md).

The importer is specific to this ward. To refresh, install requests, numpy, shapely 2.1 or newer and mapbox-vector-tile in a separate Python environment. Run tools/geography.py by absolute path from an empty scratch directory. It downloads source tiles into that directory and replaces this folder’s map.json. Review the diff and recheck every landmark against the new geometry. No download is needed for ordinary builds.

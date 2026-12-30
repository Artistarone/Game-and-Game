class_name Raw
extends RefCounted
# Models, land and sounds are read as they are, not as the engine would convert them.
# In the packed program they carry .bin behind their names, so that the engine takes them along untouched (see build.sh).
static func at(p: String) -> String: return p if FileAccess.file_exists(p) else p + ".bin"
static func bytes(p: String) -> PackedByteArray: return FileAccess.get_file_as_bytes(at(p))
static func text(p: String) -> String: return FileAccess.get_file_as_string(at(p))
static func names(dir: String) -> Array:
	var o := []; for f in DirAccess.get_files_at(dir): o.append(f.trim_suffix(".bin"))
	return o
static func scene(p: String) -> Node:
	var st := GLTFState.new(); var d := GLTFDocument.new()
	if d.append_from_buffer(bytes(p), "", st) != OK: push_error("cannot read " + p); return null
	return d.generate_scene(st)

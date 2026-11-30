import Foundation

/// The handful of preferences that outlive a launch. Not a settings framework —
/// a few keys and the reads that seed the store.
enum Defaults {
    static var dailyTarget: Int {
        get { dailyTargets.contains(UserDefaults.standard.integer(forKey: "dailyTarget")) ? UserDefaults.standard.integer(forKey: "dailyTarget") : 15 }
        set { UserDefaults.standard.set(newValue, forKey: "dailyTarget") }
    }
    /// Writing this also pins the *interface* to the same language:
    /// `AppleLanguages` is what `Bundle.main` reads to pick an `.lproj`, so one
    /// key covers every `Text` and every `String(localized:)` at once. It is
    /// read at launch and never again, which is why screen 13 makes the learner
    /// relaunch rather than pretending the switch took effect live.
    static var language: String {
        get { UserDefaults.standard.string(forKey: "language") ?? AtlasAPI.deviceLanguage }
        set {
            UserDefaults.standard.set(newValue, forKey: "language")
            UserDefaults.standard.set([newValue], forKey: "AppleLanguages")
        }
    }
    static var dictationOn: Bool {
        get { UserDefaults.standard.object(forKey: "dictation") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "dictation") }
    }
    static var readAloudOn: Bool {
        get { UserDefaults.standard.object(forKey: "readAloud") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "readAloud") }
    }
    /// Socratic answers by voice. Off until the learner asks for it: opening on
    /// a live mic set off two permission prompts mid-lesson and recorded
    /// whoever was nearby. Once chosen, it sticks.
    static var prefersVoice: Bool {
        get { UserDefaults.standard.bool(forKey: "prefersVoice") }
        set { UserDefaults.standard.set(newValue, forKey: "prefersVoice") }
    }
    /// Review reminders: on, and the time of day (minutes after midnight).
    static var reminderOn: Bool {
        get { UserDefaults.standard.bool(forKey: "reminderOn") }
        set { UserDefaults.standard.set(newValue, forKey: "reminderOn") }
    }
    static var reminderMinutes: Int {
        get { UserDefaults.standard.object(forKey: "reminderMinutes") as? Int ?? 19 * 60 }
        set { UserDefaults.standard.set(newValue, forKey: "reminderMinutes") }
    }
    /// The pass that was on screen when the app last went away, as
    /// `topic|node|phase`. Everything *inside* a pass is already on the server —
    /// the reading's place, the transcript, the mastery — so all a relaunch is
    /// missing is which screen the learner was on. Empty means the map.
    static var openSession: String {
        get { UserDefaults.standard.string(forKey: "openSession") ?? "" }
        set { UserDefaults.standard.set(newValue, forKey: "openSession") }
    }
    /// The map the learner last had open. The library is ordered by when a
    /// topic's *settings* last changed, so without this a relaunch opened
    /// whichever map was edited last rather than the one being worked on.
    static var lastTopic: String {
        get { UserDefaults.standard.string(forKey: "lastTopic") ?? "" }
        set { UserDefaults.standard.set(newValue, forKey: "lastTopic") }
    }
    static var streak: Int {
        get { UserDefaults.standard.integer(forKey: "streak") }
        set { UserDefaults.standard.set(newValue, forKey: "streak") }
    }
    /// A map's mock exam — the paper being sat and the finished ones — kept on
    /// this device per topic, as the web keeps it in `localStorage`
    /// (`lib/examStore.ts`, same key). It is the learner's own rehearsal, not
    /// mastery and not content, so it never travels in the run. Anything
    /// unreadable is an empty book: a bad save costs the resume, never the exam.
    static func exam(_ topicId: String) -> ExamSave {
        guard let data = UserDefaults.standard.data(forKey: "atlas.exam.v1.\(topicId)"),
              let save = try? JSONDecoder().decode(ExamSave.self, from: data) else { return ExamSave() }
        return save
    }
    static func setExam(_ save: ExamSave, for topicId: String) {
        let key = "atlas.exam.v1.\(topicId)"
        if save.session == nil, save.attempts.isEmpty { return UserDefaults.standard.removeObject(forKey: key) }
        UserDefaults.standard.set(try? JSONEncoder().encode(save), forKey: key)
    }
    static var lastActiveDay: String {
        get { UserDefaults.standard.string(forKey: "lastActiveDay") ?? "" }
        set { UserDefaults.standard.set(newValue, forKey: "lastActiveDay") }
    }
}

import Navigation
import SwiftUI
import UIKit

/// The shell: it holds the store and the tab navigator, and renders. No logic
/// of its own — the web app's `AtlasApp.tsx` split, kept.
public struct RootView: View {
    @State private var store: AtlasStore
    @State private var launch = LaunchViewModel()
    /// One navigator per tab, so a stack survives a trip through another tab.
    @StateObject private var tabs = AtlasTabNavigator(initialTab: .home)
    /// The splash's own arrival — the one piece of state the shell draws with.
    @State private var settled = false
    /// The saved pass is replayed once per launch, not once per time the shell
    /// happens to be rebuilt — signing out and back in starts a new session,
    /// and that one leaves from the map like any other.
    @State private var resumed = false
    @Environment(\.scenePhase) private var scenePhase

    public init(store: AtlasStore) {
        _store = State(initialValue: store)
    }

    public var body: some View {
        Group {
            if !launch.restored || store.opening {
                // Nothing of the app is drawn until the stored session has been
                // picked up — and again while a fresh sign-in pulls its library,
                // or the map lands on top of a flash of onboarding. What is
                // drawn is the wordmark, on the same paper the static launch
                // screen ends on, so the hand-off is invisible and the app
                // arrives out of it rather than after it.
                splash.transition(.opacity)
            } else if store.signedIn, store.libraryFailed, store.graph.nodes.isEmpty {
                // Before onboarding on purpose: an empty library and a library
                // that could not be read look identical here, and showing the
                // map builder for the second one invites the learner to rebuild
                // a map they already have — over the row they already have.
                unreachable.transition(.opacity)
            } else if let onboarding = launch.onboarding, store.signedIn, store.graph.nodes.isEmpty {
                flow(onboarding).transition(.opacity)
            } else if store.signedIn {
                shell.transition(.opacity)
            } else {
                AuthView(notice: launch.notice).transition(.opacity)
            }
        }
        // Signing in, finishing onboarding and signing out all swap the whole
        // app underneath the learner. A cut there reads as a relaunch.
        .animation(Motion.enter, value: launch.restored)
        .animation(Motion.enter, value: store.opening)
        .animation(Motion.enter, value: store.libraryFailed)
        .animation(Motion.enter, value: store.signedIn)
        .animation(Motion.enter, value: store.graph.nodes.isEmpty)
        .paper()
        .environment(store)
        .task { await launch.restore(store) }
        // The debounce sleeps two seconds and a suspended process does not
        // resume a `Task.sleep`: without this, everything done in the last beat
        // before the learner swipes up is simply dropped. The background task is
        // the window the upsert lands in.
        //
        // `.background` only: going through `.inactive` on the way there fired
        // it twice. The expiration handler ends the window if the write hangs
        // past what the OS grants — a task left open is a process it kills.
        .onChange(of: scenePhase) { _, phase in
            guard phase == .background else { return }
            var window = UIBackgroundTaskIdentifier.invalid
            let end = {
                guard window != .invalid else { return }
                UIApplication.shared.endBackgroundTask(window)
                window = .invalid
            }
            window = UIApplication.shared.beginBackgroundTask(withName: "atlas.flush") { end() }
            Task {
                await store.saveNow()
                end()
            }
        }
        .onOpenURL { url in Task { await launch.arrived(from: url, into: store) } }
        // A password-reset link has signed the learner in; this asks what the
        // password is now, over whatever screen that landed them on.
        .alert("Crie uma senha nova", isPresented: Bindable(launch).recovering) {
            SecureField("Senha nova", text: Bindable(launch).newPassword)
                .textContentType(.newPassword)
            Button("Salvar") { Task { await launch.savePassword(store) } }
            Button("Agora não", role: .cancel) {}
        } message: {
            if launch.passwordMessage.isEmpty {
                Text("Você entrou pelo link de redefinição. Escolha a senha que vai usar daqui em diante.")
            } else {
                Text(verbatim: launch.passwordMessage)
            }
        }
        // Signing out takes the map with it; the stacks that were drawn over it
        // must not survive into the next learner's session.
        .onChange(of: store.signedIn) { _, signedIn in
            if !signedIn {
                // Not `resetAllTabs()`: its `popToRoot` returns early when the
                // stack is empty, which is exactly the Mapa tab's normal state
                // with the node drawer open — the previous learner's drawer
                // would survive into the next learner's map. `reset()` has no
                // such guard and clears history too.
                tabs.navigators.values.forEach { $0.reset() }
                tabs.switchTab(to: .home)
                // Including the pass that was open: the next person to hold the
                // phone must not be dropped into somebody else's Crucible.
                SessionViewModel.forget()
                // The auth screen is about to be rebuilt: it must not open
                // carrying the notice from a link this learner already dealt with.
                launch.clearNotice()
            }
        }
        // The map emptying is what puts the shell back on onboarding, and both
        // ways in there — signing out and starting a second map — need the
        // machine rebuilt rather than the finished one re-shown.
        .onChange(of: store.graph.nodes.isEmpty) { _, empty in
            if empty { launch.restartOnboarding(store) }
            // A map that just built opens on it — no placement in between.
            else if launch.onboarding?.committed == true {
                tabs.switchTab(to: .map)
            }
        }
        // Every rung of every concept is warmed up front, whichever screen is
        // open — the web's warm pass runs regardless of screen too.
        .task(id: "\(store.topicId ?? "")·\(store.graph.nodes.count)") {
            if !store.graph.nodes.isEmpty { store.warmMap() }
        }
    }

    /// The first beat of every launch: the wordmark on paper, settling as the
    /// stored session is picked up. It fades up rather than cutting in, so a
    /// restore that finishes in a frame reads as one arrival and not a flash.
    private var splash: some View {
        // The web's `AppGate`: the rose, and the tagline under it.
        VStack(spacing: 22) {
            CompassRose(size: 88)
            Kicker("Atlas · aprenda qualquer coisa, a fundo", size: 11)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .paper()
        .scaleEffect(settled ? 1 : 0.96)
        .opacity(settled ? 1 : 0)
        .task { withAnimation(Motion.enter) { settled = true } }
    }

    /// Reopen the pass the last launch was in the middle of, over the Mapa tab
    /// it was pushed from — so backing out of it lands on the map, exactly
    /// where backing out of it would have landed yesterday.
    private func resume() {
        guard !resumed else { return }
        resumed = true
        guard let (node, phase) = SessionViewModel.resumable(in: store) else { return }
        tabs.navigate(to: .session(node, phase: phase, resumed: true), inTab: .map)
    }

    /// The library did not load. Said plainly, because the one thing the
    /// learner must not conclude is that their maps are gone.
    private var unreachable: some View {
        VStack(spacing: 16) {
            Text("Não foi possível carregar seus mapas")
                .font(.atlas(.display, 24))
                .foregroundStyle(Palette.ink)
                .multilineTextAlignment(.center)
            Text("Eles estão salvos — foi a conexão que falhou. Tente de novo.")
                .font(.atlas(.serif, 16))
                .foregroundStyle(Palette.inkMuted)
                .multilineTextAlignment(.center)
            CTAButton("Tentar de novo") { Task { await store.loadLibrary() } }
                .frame(maxWidth: 280)
                .padding(.top, 6)
        }
        .padding(28)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .paper()
    }

    /// Onboarding, in the order the design draws it: the form, then the
    /// assembly beat. One switch, no navigation stack — neither is a place you
    /// go back to.
    @ViewBuilder
    private func flow(_ onboarding: OnboardingViewModel) -> some View {
        Group {
            switch onboarding.stage {
            case .welcome: WelcomeView(onboarding: onboarding)
            case .building: BuildingView(onboarding: onboarding)
            }
        }
        // Two beats of one arrival, not two screens: they cross-fade in
        // place over the map assembling behind them.
        .transition(.opacity)
        .animation(Motion.enter, value: onboarding.stage)
    }

    private var shell: some View {
        // The save banner sits *above* the tabs in a stack, not as an inset:
        // the `TabView` never hands an outer inset to its tabs, so the inset
        // banner drew straight over every header underneath it.
        VStack(spacing: 0) {
            if store.saveFailed {
                // The web's `SaveFailedPill`: danger ink on its own wash.
                Chip("Progresso não salvo · tentando de novo", dot: Palette.dangerInk, tint: Palette.dangerInk,
                     background: Palette.dangerBg)
                    .padding(.vertical, 6)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
            NavigationTabView(tabs)
                // Over the tabs, not an inset: each tab root reserves the room
                // (`AtlasTab.tabContent`) so its content can scroll under the glass.
                .overlay(alignment: .bottom) { AtlasTabBar(tabs: tabs) }
        }
        .environmentObject(tabs)
            // A pass the app was killed in the middle of. Everything in it is
            // on the server — the reading's place, the transcript, the mastery
            // — so all that was lost was the screen, and a learner who left
            // mid-Perform came back to "Boa noite".
            .task { resume() }
            .tint(Palette.accent)
            // A save that never landed looks exactly like one that did. It says
            // so, permanently, until the retry gets through (the chip above).
            //
            // The copy names no cause. It used to say "sem conexão", which was
            // a guess and usually the wrong one: the failure that produced it
            // in production was a 404 on a topic row that no longer existed,
            // with four bars of signal. Saying what is true — not saved, still
            // trying — is the one sentence that holds for every cause.
            .animation(Motion.enter, value: store.saveFailed)
            // What a pass or a card just did to the map, said once. Over the
            // content rather than an inset: it is gone in a few seconds, and a
            // layout that jumps for a sentence is worse than one line covered.
            .overlay(alignment: .bottom) {
                if let toast = store.toast {
                    Text(verbatim: toast)
                        .font(.atlas(.serif, 16))
                        .foregroundStyle(Palette.accentInk)
                        .lineSpacing(3)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.horizontal, 20)
                        .padding(.vertical, 13)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        // The web's `Toast`: an ink slip, engraved 3pt corners.
                        .background(Palette.ink, in: .rect(cornerRadius: 3))
                        .shadow(color: Palette.ink.opacity(0.3), radius: 16, y: 12)
                        .padding(.horizontal, Metrics.gutter)
                        // Above the tab bar.
                        .padding(.bottom, AtlasTabBar.reserve + 4)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                        .onAppear { AccessibilityNotification.Announcement(toast).post() }
                        .id(toast)
                }
            }
            .animation(Motion.enter, value: store.toast)
    }
}

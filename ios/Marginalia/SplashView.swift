// Picks up exactly where the system launch screen leaves off (same background and
// artwork, same position), then draws a rule, shows a line of text and fades into the app.

import SwiftUI

struct SplashView: View {
    var onFinished: () -> Void

    @State private var ruleWidth: CGFloat = 0
    @State private var taglineShown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Color("LaunchBackground")
            Image("LaunchMark")
            // The artwork is 240×200 pt and centred; the wordmark's baseline sits ~68 pt below the centre.
            VStack(spacing: 14) {
                Capsule().fill(Color.accent).frame(width: ruleWidth, height: 2)
                Text("Your highlights, gathered")
                    .font(.system(size: 15, weight: .regular, design: .serif).italic())
                    .foregroundStyle(Color.inkSoft)
                    .opacity(taglineShown ? 1 : 0)
                    .offset(y: taglineShown ? 0 : 6)
            }
            .offset(y: 100)
        }
        .ignoresSafeArea()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Marginalia")
        .task {
            if reduceMotion {
                try? await Task.sleep(for: .milliseconds(300))
                return onFinished()
            }
            withAnimation(.easeInOut(duration: 0.55)) { ruleWidth = 56 }
            try? await Task.sleep(for: .milliseconds(250))
            withAnimation(.easeOut(duration: 0.5)) { taglineShown = true }
            try? await Task.sleep(for: .milliseconds(750))
            onFinished()
        }
    }
}

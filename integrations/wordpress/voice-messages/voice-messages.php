<?php
/**
 * Plugin Name:       Voice Messages
 * Description:       Lets visitors leave a voice message. Adds a recorder at the end of posts, a [voice_message] shortcode and an optional floating button. Messages go to the shared voice inbox (/admin on the Voice Messages Worker).
 * Version:           1.1.0
 * Requires at least: 5.8
 * Requires PHP:      7.4
 * License:           GPL-2.0-or-later
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Voice_Messages_Plugin {
	const OPTION = 'voice_messages_settings';

	public static function defaults() {
		return array(
			'worker_url'       => 'https://voice-messages.mico-santos.workers.dev',
			'site_key'         => sanitize_title( wp_parse_url( home_url(), PHP_URL_HOST ) ),
			'color'            => '#d9462b',
			'auto_insert'      => 1,
			'post_types'       => 'post',
			'post_heading'     => 'Got a question or a take on this? Leave us a voice message.',
			'post_subtitle'    => 'Record up to 5 minutes. You can listen back before you send it.',
			'floating'         => 0,
			'floating_label'   => 'Send a voice message',
			'floating_bottom'  => 20,
			'floating_on_post' => 0,
			'top_cta'          => 0,
			'top_cta_text'     => 'Got a tip, a correction or feedback on this story?',
			'top_cta_button'   => 'Send a voice message',
		);
	}

	public static function settings() {
		return wp_parse_args( get_option( self::OPTION, array() ), self::defaults() );
	}

	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'admin_menu' ) );
		add_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
		add_shortcode( 'voice_message', array( __CLASS__, 'shortcode' ) );
		add_filter( 'the_content', array( __CLASS__, 'append_to_content' ), 20 );
		add_action( 'wp_footer', array( __CLASS__, 'print_script' ), 50 );
	}

	/** True once the Worker URL is configured. */
	private static function ready( $s ) {
		return ! empty( $s['worker_url'] ) && wp_http_validate_url( $s['worker_url'] );
	}

	private static $needs_script = false;

	/** Markup for an inline recorder; widget.js turns it into an auto-sized iframe. */
	private static function recorder_markup( $args ) {
		$s    = self::settings();
		$attr = array(
			'data-voice-recorder' => '',
			'data-site'           => $s['site_key'],
			'data-placement'      => $args['placement'],
			'data-color'          => $s['color'],
		);
		foreach ( array( 'title', 'subtitle', 'max', 'anonymous', 'theme' ) as $k ) {
			if ( isset( $args[ $k ] ) && '' !== $args[ $k ] ) {
				$attr[ 'data-' . $k ] = $args[ $k ];
			}
		}
		$html = '';
		foreach ( $attr as $k => $v ) {
			$html .= ' ' . esc_attr( $k ) . ( '' === $v ? '' : '="' . esc_attr( $v ) . '"' );
		}
		self::$needs_script = true;
		return '<div class="voice-message-embed" style="margin:2em 0"><div' . $html . '></div>'
			. '<noscript><a href="' . esc_url( trailingslashit( $s['worker_url'] ) . 'record?site=' . rawurlencode( $s['site_key'] ) ) . '">'
			. esc_html__( 'Leave us a voice message', 'voice-messages' ) . '</a></noscript></div>';
	}

	/** [voice_message placement="contact" title="..." subtitle="..." anonymous="1" max="180"] */
	public static function shortcode( $atts ) {
		$s = self::settings();
		if ( ! self::ready( $s ) ) {
			return '';
		}
		$atts = shortcode_atts(
			array(
				'placement' => 'shortcode',
				'title'     => '',
				'subtitle'  => '',
				'anonymous' => '',
				'max'       => '',
				'theme'     => '',
			),
			$atts,
			'voice_message'
		);
		return self::recorder_markup( $atts );
	}

	/** Auto-insert the recorder after the article body (above comments) on single posts. */
	public static function append_to_content( $content ) {
		$s = self::settings();
		if ( ! self::ready( $s ) || ( empty( $s['auto_insert'] ) && empty( $s['top_cta'] ) ) ) {
			return $content;
		}
		$types = array_filter( array_map( 'trim', explode( ',', $s['post_types'] ) ) );
		if ( is_feed() || ! is_singular( $types ) || ! in_the_loop() || ! is_main_query() ) {
			return $content;
		}
		if ( get_post_meta( get_the_ID(), '_voice_messages_disable', true ) ) {
			return $content;
		}
		if ( ! empty( $s['top_cta'] ) ) {
			$content = self::cta_markup( $s ) . $content;
		}
		if ( ! empty( $s['auto_insert'] ) && ! has_shortcode( $content, 'voice_message' ) ) {
			$content .= self::recorder_markup(
				array(
					'placement' => 'post-footer',
					'title'     => $s['post_heading'],
					'subtitle'  => $s['post_subtitle'],
				)
			);
		}
		return $content;
	}

	/** Slim "tip or feedback?" bar for the top of a post; opens the recorder in a popup. */
	private static function cta_markup( $s ) {
		self::$needs_script = true;
		$c = $s['color'];
		return '<div class="voice-message-cta" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 14px;margin:0 0 1.5em;border:1px solid ' . esc_attr( $c ) . '33;border-left:4px solid ' . esc_attr( $c ) . ';border-radius:8px;background:' . esc_attr( $c ) . '0D;font-size:15px;line-height:1.4">'
			. '<span style="flex:1 1 220px">' . esc_html( $s['top_cta_text'] ) . '</span>'
			. '<button type="button" data-voice-open data-site="' . esc_attr( $s['site_key'] ) . '" data-placement="article-top" data-color="' . esc_attr( $c ) . '"'
			. ' data-title="' . esc_attr__( 'Tip, correction or feedback?', 'voice-messages' ) . '" data-subtitle="' . esc_attr__( "Tell us in a voice message. Add your email if you'd like a reply.", 'voice-messages' ) . '"'
			. ' style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border:0;border-radius:999px;background:' . esc_attr( $c ) . ';color:#fff;font:inherit;font-weight:600;cursor:pointer;white-space:nowrap">'
			. '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1"/><path d="M12 18v4"/></svg>'
			. esc_html( $s['top_cta_button'] ) . '</button></div>';
	}

	public static function print_script() {
		$s = self::settings();
		if ( ! self::ready( $s ) ) {
			return;
		}
		$floating = ! empty( $s['floating'] );
		// Single posts already have the inline recorder; skip the button there unless asked.
		if ( $floating && empty( $s['floating_on_post'] ) && ! empty( $s['auto_insert'] ) && is_singular( array_filter( array_map( 'trim', explode( ',', $s['post_types'] ) ) ) ) ) {
			$floating = false;
		}
		if ( ! $floating && ! self::$needs_script ) {
			return;
		}
		printf(
			'<script src="%s" defer data-site="%s" data-color="%s" data-label="%s" data-bottom="%d"%s></script>' . "\n",
			esc_url( trailingslashit( $s['worker_url'] ) . 'widget.js' ),
			esc_attr( $s['site_key'] ),
			esc_attr( $s['color'] ),
			esc_attr( $s['floating_label'] ),
			absint( $s['floating_bottom'] ),
			$floating ? '' : ' data-mode="inline"'
		);
	}

	/* ---------- Settings screen (Settings → Voice Messages) ---------- */

	public static function admin_menu() {
		add_options_page( 'Voice Messages', 'Voice Messages', 'manage_options', 'voice-messages', array( __CLASS__, 'render_settings' ) );
	}

	public static function register_settings() {
		register_setting(
			'voice_messages',
			self::OPTION,
			array( 'sanitize_callback' => array( __CLASS__, 'sanitize' ) )
		);
	}

	public static function sanitize( $in ) {
		$d   = self::defaults();
		$out = array();
		$out['worker_url']       = esc_url_raw( untrailingslashit( trim( $in['worker_url'] ?? '' ) ) );
		$out['site_key']         = preg_replace( '/[^a-z0-9._\/-]/', '', strtolower( $in['site_key'] ?? $d['site_key'] ) );
		$out['color']            = sanitize_hex_color( $in['color'] ?? '' ) ?: $d['color'];
		$out['auto_insert']      = empty( $in['auto_insert'] ) ? 0 : 1;
		$out['post_types']       = sanitize_text_field( $in['post_types'] ?? $d['post_types'] );
		$out['post_heading']     = sanitize_text_field( $in['post_heading'] ?? '' );
		$out['post_subtitle']    = sanitize_text_field( $in['post_subtitle'] ?? '' );
		$out['floating']         = empty( $in['floating'] ) ? 0 : 1;
		$out['floating_label']   = sanitize_text_field( $in['floating_label'] ?? $d['floating_label'] );
		$out['floating_bottom']  = min( 400, absint( $in['floating_bottom'] ?? 20 ) );
		$out['floating_on_post'] = empty( $in['floating_on_post'] ) ? 0 : 1;
		$out['top_cta']          = empty( $in['top_cta'] ) ? 0 : 1;
		$out['top_cta_text']     = sanitize_text_field( $in['top_cta_text'] ?? $d['top_cta_text'] );
		$out['top_cta_button']   = sanitize_text_field( $in['top_cta_button'] ?? $d['top_cta_button'] );
		return $out;
	}

	public static function render_settings() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$s    = self::settings();
		$name = self::OPTION;
		$row  = function ( $label, $field, $help = '' ) {
			echo '<tr><th scope="row">' . esc_html( $label ) . '</th><td>' . $field; // phpcs:ignore WordPress.Security.EscapeOutput -- fields are escaped below.
			if ( $help ) {
				echo '<p class="description">' . esc_html( $help ) . '</p>';
			}
			echo '</td></tr>';
		};
		$text = function ( $key, $class = 'regular-text', $type = 'text' ) use ( $s, $name ) {
			return sprintf( '<input type="%s" class="%s" name="%s[%s]" value="%s">', esc_attr( $type ), esc_attr( $class ), esc_attr( $name ), esc_attr( $key ), esc_attr( $s[ $key ] ) );
		};
		$check = function ( $key, $label ) use ( $s, $name ) {
			return sprintf( '<label><input type="checkbox" name="%s[%s]" value="1"%s> %s</label>', esc_attr( $name ), esc_attr( $key ), checked( ! empty( $s[ $key ] ), true, false ), esc_html( $label ) );
		};
		?>
		<div class="wrap">
			<h1>Voice Messages</h1>
			<p>Visitors record a message in the browser. Every site sends to the same inbox: <strong><?php echo $s['worker_url'] ? esc_html( $s['worker_url'] . '/admin' ) : 'set the Worker URL below'; ?></strong>.</p>
			<form method="post" action="options.php">
				<?php settings_fields( 'voice_messages' ); ?>
				<h2 class="title">Connection</h2>
				<table class="form-table" role="presentation">
					<?php
					$row( 'Worker URL', $text( 'worker_url', 'regular-text', 'url' ), 'e.g. https://voice.example.workers.dev (no trailing slash)' );
					$row( 'Site key', $text( 'site_key' ), 'How this site is labelled in the inbox: podwires, podtoolbox or trailermixtape.' );
					$row( 'Accent colour', $text( 'color', 'small-text' ), 'Hex colour, e.g. #4840B0' );
					?>
				</table>
				<h2 class="title">In posts</h2>
				<table class="form-table" role="presentation">
					<?php
					$row( 'Auto-insert', $check( 'auto_insert', 'Add the recorder at the end of every post, above the comments' ), 'Turn it off for one post with a custom field named _voice_messages_disable = 1, or place it by hand with [voice_message].' );
					$row( 'Post types', $text( 'post_types' ), 'Comma-separated, e.g. post or post,resource' );
					$row( 'Heading', $text( 'post_heading', 'large-text' ) );
					$row( 'Subheading', $text( 'post_subtitle', 'large-text' ) );
					?>
				</table>
				<h2 class="title">Floating button</h2>
				<table class="form-table" role="presentation">
					<?php
					$row( 'Show', $check( 'floating', 'Show a floating "voice message" button in the corner of every page' ) );
					$row( 'Label', $text( 'floating_label' ) );
					$row( 'Distance from bottom (px)', $text( 'floating_bottom', 'small-text', 'number' ), 'Raise it above sticky bars, app-install banners or cookie bars. 90 clears most mobile bottom bars.' );
					$row( 'On posts too', $check( 'floating_on_post', 'Also show the button on posts that already have the inline recorder' ) );
					?>
				</table>
				<?php submit_button(); ?>
			</form>
			<h2>Shortcode</h2>
			<p><code>[voice_message placement="contact" title="Talk to us" subtitle="Leave a message, we reply within a day"]</code></p>
			<p>Options: <code>placement</code> (shows in the inbox, so you can see which spot works), <code>title</code>, <code>subtitle</code>, <code>max</code> (seconds), <code>anonymous="1"</code> (don't store browser or country), <code>theme="light|dark"</code>.</p>
		</div>
		<?php
	}
}

Voice_Messages_Plugin::init();
